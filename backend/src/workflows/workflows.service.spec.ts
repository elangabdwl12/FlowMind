import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { CurrentMembership } from '../common/decorators/current-user.decorator.js';
import { SecretBox } from '../common/crypto/secret-box.js';
import type { ConnectionsService } from '../connections/connections.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { BLANK_GRAPH, TEMPLATES } from './templates.js';
import { canManageWorkflow, copyName, NAME_MAX } from './workflow-rules.js';
import { WorkflowsService } from './workflows.service.js';

const row = {
  id: 'wf1',
  name: 'Daily digest',
  description: 'Every morning',
  status: 'ACTIVE',
  trigger: 'MANUAL',
  draftGraph: BLANK_GRAPH,
  draftRevision: 3,
  publishedRevision: null,
  timeZone: null,
  nextRunAt: null,
  webhookVersion: 0,
  createdById: 'u1',
  createdBy: { id: 'u1', name: 'Maya' },
  createdAt: new Date(),
  updatedAt: new Date(),
};

function setup(found: unknown = row) {
  const workflow = {
    findMany: vi.fn().mockResolvedValue([row]),
    findFirst: vi.fn().mockResolvedValue(found),
    create: vi.fn(({ data }: { data: object }) => Promise.resolve({ ...row, status: 'DRAFT', ...data })),
    update: vi.fn(({ data }: { data: object }) => Promise.resolve({ ...row, ...data })),
    updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    delete: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    count: vi.fn().mockResolvedValue(0),
  };
  const connections = { allExist: vi.fn().mockResolvedValue(true) };
  const service = new WorkflowsService(
    { workflow } as unknown as PrismaService,
    connections as unknown as ConnectionsService,
    new SecretBox(),
  );
  return { workflow, connections, service };
}

const as = (role: CurrentMembership['role'], userId = 'u1'): CurrentMembership => ({
  id: 'm',
  workspaceId: 'w1',
  userId,
  role,
});

describe('WorkflowsService', () => {
  it('daftar hanya mengambil workflow di workspace aktif dan tidak membawa graf', async () => {
    const { workflow, service } = setup();
    const [item] = await service.list(as('MEMBER', 'u2'));
    expect(workflow.findMany.mock.calls[0][0].where).toEqual({ workspaceId: 'w1' });
    expect(item).toMatchObject({ steps: ['trigger.manual'], canManage: false });
    expect(item).not.toHaveProperty('draftGraph');
  });

  it('membuat dari template mengisi graf dan jenis pemicu', async () => {
    const { workflow, service } = setup();
    const result = await service.create(as('MEMBER'), { name: 'News', templateKey: 'daily-news-digest' });
    expect(workflow.create.mock.calls[0][0].data).toMatchObject({ trigger: 'SCHEDULE', createdById: 'u1' });
    expect(result.steps).toContain('ai.summarize');
  });

  it('menolak workflow baru saat batas workspace tercapai', async () => {
    const { workflow, service } = setup();
    workflow.count.mockResolvedValue(200);
    await expect(service.create(as('MEMBER'), { name: 'News' })).rejects.toThrow('already has 200 workflows');
    await expect(service.duplicate(as('MEMBER'), 'wf1')).rejects.toThrow('already has 200 workflows');
    expect(workflow.create).not.toHaveBeenCalled();
  });

  it('salinan menjadi draf milik orang yang menduplikat', async () => {
    const { workflow, service } = setup();
    await service.duplicate(as('MEMBER', 'u2'), 'wf1');
    const { data } = workflow.create.mock.calls[0][0] as { data: Record<string, unknown> };
    expect(data).toMatchObject({ name: 'Daily digest (copy)', createdById: 'u2' });
    expect(data).not.toHaveProperty('status');
  });

  it('Member tidak bisa mengubah atau menghapus workflow orang lain (403)', async () => {
    const { workflow, service } = setup();
    await expect(service.update(as('MEMBER', 'u2'), 'wf1', { name: 'X1' })).rejects.toThrow(ForbiddenException);
    await expect(service.remove(as('MEMBER', 'u2'), 'wf1')).rejects.toThrow(ForbiddenException);
    expect(workflow.update).not.toHaveBeenCalled();
    expect(workflow.delete).not.toHaveBeenCalled();
  });

  it('workflow di workspace lain dijawab 404', async () => {
    const { workflow, service } = setup(null);
    await expect(service.get(as('OWNER'), 'wf-lain')).rejects.toThrow(NotFoundException);
    expect(workflow.findFirst.mock.calls[0][0].where).toEqual({ id: 'wf-lain', workspaceId: 'w1' });
  });

  it('deskripsi kosong dihapus, deskripsi yang tidak dikirim tidak diubah', async () => {
    const { workflow, service } = setup();
    await service.update(as('OWNER'), 'wf1', { name: 'Baru', description: '' });
    expect(workflow.update.mock.calls[0][0].data).toEqual({ name: 'Baru', description: null });
    await service.update(as('OWNER'), 'wf1', { name: 'Baru' });
    expect(workflow.update.mock.calls[1][0].data).toEqual({ name: 'Baru', description: undefined });
  });
});

describe('aturan workflow', () => {
  it('Admin boleh mengelola semua, Member hanya buatannya', () => {
    expect(canManageWorkflow({ userId: 'u2', role: 'ADMIN' }, { createdById: 'u1' })).toBe(true);
    expect(canManageWorkflow({ userId: 'u1', role: 'MEMBER' }, { createdById: 'u1' })).toBe(true);
    expect(canManageWorkflow({ userId: 'u2', role: 'MEMBER' }, { createdById: null })).toBe(false);
  });

  it('nama salinan tidak melewati batas panjang', () => {
    expect(copyName('a'.repeat(NAME_MAX))).toHaveLength(NAME_MAX);
  });

  describe('saveGraph', () => {
    const [start] = BLANK_GRAPH.nodes;
    const daily = {
      ...BLANK_GRAPH,
      nodes: [{ ...start, type: 'trigger.schedule' as const, config: { time: '08:00' } }],
    };

    it('menyimpan hanya jika revisinya masih sama, dan jenis pemicu ikut berganti', async () => {
      const { workflow, service } = setup();
      await service.saveGraph(as('ADMIN'), 'wf1', { ...daily, revision: 3 });
      expect(workflow.updateMany.mock.calls[0][0]).toMatchObject({
        where: { id: 'wf1', workspaceId: 'w1', draftRevision: 3 },
        data: { trigger: 'SCHEDULE', draftRevision: { increment: 1 } },
      });
    });

    it('menolak menimpa perubahan orang lain', async () => {
      const { workflow, service } = setup();
      workflow.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.saveGraph(as('OWNER'), 'wf1', { ...daily, revision: 2 })).rejects.toThrow(
        'changed somewhere else',
      );
    });

    it('menolak susunan tanpa pemicu dan anggota yang bukan pembuatnya', async () => {
      const { workflow, service } = setup();
      await expect(service.saveGraph(as('OWNER'), 'wf1', { nodes: [], edges: [], revision: 3 })).rejects.toThrow();
      await expect(service.saveGraph(as('MEMBER', 'u2'), 'wf1', { ...daily, revision: 3 })).rejects.toThrow(
        ForbiddenException,
      );
      expect(workflow.updateMany).not.toHaveBeenCalled();
    });
  });
});

describe('Menerbitkan workflow', () => {
  const zone = { revision: 3, timeZone: 'Asia/Jakarta' };
  const template = TEMPLATES.find((t) => t.key === 'daily-news-digest')!.graph;
  const ready = {
    ...template,
    nodes: template.nodes.map((n) => ({
      ...n,
      config: {
        ...n.config,
        ...(n.id === 'fetch' && { url: 'https://example.com' }),
        ...(n.id === 'post' && { connection: 'c1' }),
      },
    })),
  };

  it('menyalin draf menjadi versi aktif dan menjadwalkan giliran berikutnya', async () => {
    const { workflow, service } = setup({ ...row, draftGraph: ready });
    await service.publish(as('OWNER'), 'wf1', zone);
    const { where, data } = workflow.updateMany.mock.calls[0][0] as { where: object; data: { nextRunAt: Date } };
    expect(where).toMatchObject({ workspaceId: 'w1', draftRevision: 3 });
    expect(data).toMatchObject({ status: 'ACTIVE', publishedGraph: ready, publishedRevision: 3 });
    expect(data.nextRunAt.toISOString()).toMatch(/T01:00:00/); // 08:00 WIB
  });

  it('menolak pemicu manual, aksi yang belum disiapkan, dan koneksi yang hilang', async () => {
    await expect(setup().service.publish(as('OWNER'), 'wf1', zone)).rejects.toThrow('starts manually');
    const unfinished = setup({ ...row, draftGraph: template });
    await expect(unfinished.service.publish(as('OWNER'), 'wf1', zone)).rejects.toThrow('before publishing');
    const missing = setup({ ...row, draftGraph: ready });
    missing.connections.allExist.mockResolvedValue(false);
    await expect(missing.service.publish(as('OWNER'), 'wf1', zone)).rejects.toThrow('no longer exists');
    expect(missing.workflow.updateMany).not.toHaveBeenCalled();
  });

  it('menolak menerbitkan susunan yang sudah diubah orang lain', async () => {
    const { workflow, service } = setup({ ...row, draftGraph: ready });
    workflow.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.publish(as('OWNER'), 'wf1', zone)).rejects.toThrow('changed somewhere else');
  });

  it('melanjutkan memakai versi terbit dan menghitung ulang jadwalnya', async () => {
    const { workflow, service } = setup();
    workflow.findUniqueOrThrow.mockResolvedValue({ publishedGraph: ready, timeZone: 'Asia/Jakarta' });
    await service.resume(as('OWNER'), 'wf1');
    expect(workflow.updateMany.mock.calls[0][0]).toMatchObject({
      where: { status: 'PAUSED' },
      data: { status: 'ACTIVE', nextRunAt: expect.any(Date) as Date },
    });
    workflow.findUniqueOrThrow.mockResolvedValue({ publishedGraph: null, timeZone: null });
    await expect(service.resume(as('OWNER'), 'wf1')).rejects.toThrow('Publish this workflow first');
  });

  it('alamat webhook hanya terlihat oleh pengelola, dan berubah saat diganti', async () => {
    const { service } = setup();
    const { webhookPath } = await service.get(as('OWNER'), 'wf1');
    expect(webhookPath).toMatch(/^\/api\/hooks\/wf1\/[\w-]{43}$/);
    expect((await service.get(as('MEMBER', 'u2'), 'wf1')).webhookPath).toBeNull();
    expect((await setup({ ...row, webhookVersion: 1 }).service.get(as('OWNER'), 'wf1')).webhookPath).not.toBe(
      webhookPath,
    );
  });
});
