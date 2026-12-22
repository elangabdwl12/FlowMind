import type { CurrentMembership } from '../common/decorators/current-user.decorator.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { BLANK_GRAPH } from '../workflows/templates.js';
import type { RunQueue } from './engine/run-queue.js';
import { PAGE_SIZE, RunsService } from './runs.service.js';

const actor = (role: CurrentMembership['role'], userId = 'u1'): CurrentMembership => ({
  id: 'm',
  workspaceId: 'w1',
  userId,
  role,
});
const row = { id: 'r1', status: 'QUEUED', workflow: { id: 'wf1', name: 'A', createdById: 'u1' } };

function setup(workflow: unknown = { draftGraph: BLANK_GRAPH, createdById: 'u1' }) {
  const run = { create: vi.fn().mockResolvedValue(row), findMany: vi.fn(), findFirst: vi.fn().mockResolvedValue(null) };
  const queue = { enqueue: vi.fn(), consume: vi.fn() };
  const prisma = { run, workflow: { findFirst: vi.fn().mockResolvedValue(workflow) } };
  return { run, queue, service: new RunsService(prisma as unknown as PrismaService, queue as unknown as RunQueue) };
}

describe('RunsService', () => {
  it('mencatat eksekusi beserta salinan graf, lalu mengantrekannya', async () => {
    const { run, queue, service } = setup();
    const result = await service.start(actor('MEMBER'), 'wf1', { message: 'Hi' });
    expect(run.create.mock.calls[0][0].data).toMatchObject({
      workspaceId: 'w1',
      graph: BLANK_GRAPH,
      input: { message: 'Hi' },
    });
    expect(queue.enqueue).toHaveBeenCalledWith('r1');
    expect(result.workflow).not.toHaveProperty('createdById');
  });

  it('Member tidak bisa menjalankan workflow orang lain', async () => {
    const { run, service } = setup();
    await expect(service.start(actor('MEMBER', 'u2'), 'wf1', {})).rejects.toThrow('they created');
    expect(run.create).not.toHaveBeenCalled();
  });

  it('graf yang tidak sah ditolak sebelum dicatat', async () => {
    const { run, service } = setup({ draftGraph: { nodes: [], edges: [] }, createdById: 'u1' });
    await expect(service.start(actor('OWNER'), 'wf1', {})).rejects.toThrow('exactly one trigger');
    expect(run.create).not.toHaveBeenCalled();
  });

  it('daftar dibatasi ke workspace aktif dan memberi tahu jika masih ada halaman lain', async () => {
    const { run, service } = setup();
    run.findMany.mockResolvedValue(Array.from({ length: PAGE_SIZE + 1 }, () => row));
    const page = await service.list(actor('MEMBER'), { status: 'ACTIVE' });
    expect(run.findMany.mock.calls[0][0].where).toMatchObject({ workspaceId: 'w1' });
    expect(page.items).toHaveLength(PAGE_SIZE);
    expect(page.hasMore).toBe(true);
  });

  it('eksekusi dari workspace lain dijawab 404', async () => {
    await expect(setup().service.get(actor('OWNER'), 'r9')).rejects.toThrow('Run not found');
  });
});
