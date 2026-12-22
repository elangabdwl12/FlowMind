import { SecretBox } from '../common/crypto/secret-box.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { RunsService } from '../runs/runs.service.js';
import { TEMPLATES } from '../workflows/templates.js';
import { webhookToken } from '../workflows/webhook-token.js';
import { LATE_LIMIT_MS, Scheduler } from './scheduler.js';
import { toStepData } from '../runs/step-data.js';
import { MAX_PER_MINUTE, WebhooksController } from './webhooks.controller.js';

const graphOf = (key: string) => TEMPLATES.find((t) => t.key === key)!.graph;
const fakeRuns = () => ({ startPublished: vi.fn().mockResolvedValue({ id: 'r1' }), enqueue: vi.fn() });

describe('toStepData', () => {
  it('meratakan isi, membuang nama kolom aneh, dan menolak yang bukan objek', () => {
    expect(toStepData({ name: 'Sari', qty: 2, ok: true, none: null, address: { city: 'Solo' }, 'a b': 'x' })).toEqual({
      name: 'Sari',
      qty: 2,
      ok: true,
      address: '{"city":"Solo"}',
    });
    expect(toStepData({ message: 'x'.repeat(9000) })?.message).toHaveLength(5000);
    for (const body of [undefined, null, 'teks', [1]]) expect(toStepData(body)).toBeNull();
  });
});

describe('WebhooksController', () => {
  const box = new SecretBox();

  function setup(over: object = {}, recent = 0) {
    const workflow = {
      id: 'wf1',
      status: 'ACTIVE',
      webhookVersion: 0,
      publishedGraph: graphOf('sort-contact-messages'),
      ...over,
    };
    const runs = fakeRuns();
    const prisma = {
      workflow: { findUnique: vi.fn().mockResolvedValue(workflow) },
      run: { count: vi.fn().mockResolvedValue(recent) },
    };
    const controller = new WebhooksController(prisma as unknown as PrismaService, runs as unknown as RunsService, box);
    return { runs, controller };
  }
  const [, token] = webhookToken(box, { id: 'wf1', webhookVersion: 0 }).split('/');

  it('mencatat eksekusi dari versi terbit lalu mengantrekannya', async () => {
    const { runs, controller } = setup();
    expect(await controller.receive('wf1', token, { message: 'Hi' })).toEqual({ accepted: true, runId: 'r1' });
    expect(runs.startPublished).toHaveBeenCalledWith(expect.anything(), 'WEBHOOK', { message: 'Hi' });
    expect(runs.enqueue).toHaveBeenCalledWith('r1');
  });

  it.each([
    ['token salah', {}, 0, { a: 1 }, 'x', 'not found'],
    ['alamat lama', { webhookVersion: 1 }, 0, { a: 1 }, token, 'not found'],
    ['dijeda', { status: 'PAUSED' }, 0, { a: 1 }, token, 'not active'],
    ['belum terbit', { publishedGraph: null }, 0, { a: 1 }, token, 'not active'],
    ['terbit sebagai jadwal', { publishedGraph: graphOf('daily-news-digest') }, 0, { a: 1 }, token, 'not active'],
    ['bukan objek', {}, 0, [1], token, 'JSON object'],
    ['terlalu besar', {}, 0, { a: 'x'.repeat(40_000) }, token, '32 KB'],
    ['terlalu sering', {}, MAX_PER_MINUTE, { a: 1 }, token, 'Too many'],
  ])('menolak: %s', async (_name, over, recent, body, given, message) => {
    const { runs, controller } = setup(over, recent);
    await expect(controller.receive('wf1', given, body)).rejects.toThrow(message);
    expect(runs.startPublished).not.toHaveBeenCalled();
  });
});

describe('Scheduler', () => {
  const now = new Date('2026-12-22T01:00:05Z');

  function setup(nextRunAt: Date, claimed = 1) {
    const workflow = {
      id: 'wf1',
      nextRunAt,
      timeZone: 'Asia/Jakarta',
      updatedAt: new Date(0),
      publishedGraph: graphOf('daily-news-digest'),
    };
    const updateMany = vi.fn().mockResolvedValue({ count: claimed });
    const db = { workflow: { findMany: vi.fn().mockResolvedValue([workflow]), updateMany } };
    const prisma = { ...db, $transaction: (fn: (tx: unknown) => unknown) => fn(db) };
    const runs = fakeRuns();
    return {
      runs,
      updateMany,
      scheduler: new Scheduler(prisma as unknown as PrismaService, runs as unknown as RunsService),
    };
  }

  it('menjalankan yang waktunya tiba dan memajukan giliran ke besok', async () => {
    const { runs, updateMany, scheduler } = setup(new Date('2026-12-22T01:00:00Z'));
    await scheduler.tick(now);
    expect(updateMany.mock.calls[0][0]).toMatchObject({
      where: { status: 'ACTIVE', nextRunAt: new Date('2026-12-22T01:00:00Z') },
      data: { nextRunAt: new Date('2026-12-23T01:00:00Z') },
    });
    expect(runs.enqueue).toHaveBeenCalledWith('r1');
  });

  it('tidak berjalan dua kali jika server lain sudah mengambil gilirannya', async () => {
    const { runs, scheduler } = setup(new Date('2026-12-22T01:00:00Z'), 0);
    await scheduler.tick(now);
    expect(runs.startPublished).not.toHaveBeenCalled();
  });

  it('jadwal yang sudah basi dilewati, tetapi giliran berikutnya tetap dicatat', async () => {
    const { runs, updateMany, scheduler } = setup(new Date(now.getTime() - LATE_LIMIT_MS - 1));
    await scheduler.tick(now);
    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(runs.startPublished).not.toHaveBeenCalled();
  });
});
