import type { RunQueue } from './run-queue.js';
import type { WorkflowGraph } from '../../workflows/graph.js';
import { TEMPLATES } from '../../workflows/templates.js';
import { condition } from './condition.js';
import { MAX_ATTEMPTS, retryDelay, RunEngine, type Executors } from './run-engine.js';
import { LockLostError, RunStore, type ClaimedRun, type RunEnd, type StepEnd, type StepStart } from './run-store.js';
import { StepError, type StepData } from './step.js';

type Saved = StepStart & Omit<StepEnd, 'status'> & { status: ClaimedRun['steps'][number]['status'] };

/** Penyimpanan di memori dengan aturan kunci yang sama seperti versi database. */
class MemoryStore extends RunStore {
  steps = new Map<string, Saved>();
  status: RunEnd['status'] | 'RUNNING' = 'QUEUED';
  end?: RunEnd;
  token: string | null = null;

  constructor(
    readonly graph: WorkflowGraph,
    readonly input: StepData,
  ) {
    super();
  }
  claim(id: string, token: string) {
    if (this.token || this.status === 'SUCCEEDED' || this.status === 'FAILED') return Promise.resolve(null);
    this.token = token;
    this.status = 'RUNNING';
    const steps = [...this.steps.values()].map((s) => ({ ...s, output: s.output ?? null }));
    const { graph, input } = this;
    return Promise.resolve({ id, workspaceId: 'w1', workflowName: 'Test', graph, input, testFailure: null, steps });
  }
  private check(token: string) {
    if (token !== this.token) throw new LockLostError();
  }
  async startStep(_id: string, token: string, step: StepStart) {
    this.check(token);
    this.steps.set(step.nodeId, { ...step, status: 'RUNNING' });
    return Promise.resolve();
  }
  async endStep(_id: string, token: string, nodeId: string, end: StepEnd) {
    this.check(token);
    this.steps.set(nodeId, { ...this.steps.get(nodeId)!, ...end });
    return Promise.resolve();
  }
  async release(_id: string, token: string, end: RunEnd) {
    this.check(token);
    this.end = end;
    this.status = end.status;
    this.token = null;
    return Promise.resolve();
  }
  findStranded() {
    return Promise.resolve([]);
  }
}

const { graph } = TEMPLATES.find((t) => t.key === 'sort-contact-messages')!;

function setup(urgency = 'high') {
  const store = new MemoryStore(graph, { message: 'Hello' });
  const queue = { enqueue: vi.fn().mockResolvedValue(undefined), consume: vi.fn() };
  const classify = vi.fn().mockResolvedValue({ output: { summary: 'Hi', urgency } });
  const discord = vi.fn().mockResolvedValue({ output: { channel: '#urgent' } });
  const notify = vi.fn().mockResolvedValue({ output: { notified: 2 } });
  const executors = {
    'ai.classify': { simulated: true, execute: classify },
    'logic.condition': condition,
    'action.discord': { execute: discord },
    'action.notify': { execute: notify },
    'trigger.webhook': { execute: vi.fn() },
  } as unknown as Executors;
  return {
    store,
    queue,
    classify,
    discord,
    notify,
    engine: new RunEngine(store, queue as unknown as RunQueue, executors),
  };
}

describe('RunEngine', () => {
  it.each([
    ['high', ['trigger', 'classify', 'urgent', 'alert']],
    ['low', ['trigger', 'classify', 'urgent', 'inbox']],
  ])('urgency %s mengikuti cabang yang benar', async (urgency, path) => {
    const { store, engine } = setup(urgency);
    await engine.process('r1');
    expect(store.end).toEqual({ status: 'SUCCEEDED' });
    expect([...store.steps.keys()]).toEqual(path);
  });

  it('data pemicu dan hasil langkah mengalir ke langkah berikutnya', async () => {
    const { store, discord, engine } = setup();
    await engine.process('r1');
    expect(discord.mock.calls[0][0].data).toEqual({ message: 'Hello', summary: 'Hi', urgency: 'high' });
    expect(store.steps.get('classify')).toMatchObject({ simulated: true, attempts: 1, input: { message: 'Hello' } });
  });

  it('gagal sementara dijadwalkan ulang, lalu lanjut tanpa mengulang langkah yang sudah berhasil', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { store, queue, classify, discord, engine } = setup();
    discord.mockRejectedValueOnce(new StepError('Busy', true));
    await engine.process('r1');
    expect(store.end).toMatchObject({ status: 'WAITING' });
    expect(store.steps.get('alert')).toMatchObject({ status: 'WAITING', error: 'Busy' });
    const delay = queue.enqueue.mock.calls[0][1] as number;
    // Bangun sedikit setelah nextAttemptAt, tidak pernah tepat atau sebelumnya.
    expect(delay).toBeGreaterThan(retryDelay(1));
    expect(delay).toBeLessThan(retryDelay(1) + 100);
    vi.useRealTimers();

    await engine.process('r1');
    expect(store.end).toEqual({ status: 'SUCCEEDED' });
    expect(store.steps.get('alert')).toMatchObject({ status: 'SUCCEEDED', attempts: 2 });
    expect(classify).toHaveBeenCalledTimes(1);
  });

  it('menyerah setelah percobaan terakhir', async () => {
    const { store, discord, engine } = setup();
    discord.mockRejectedValue(new StepError('Busy', true));
    for (let i = 0; i < MAX_ATTEMPTS + 2; i++) await engine.process('r1');
    expect(discord).toHaveBeenCalledTimes(MAX_ATTEMPTS);
    expect(store.end).toEqual({ status: 'FAILED', error: 'Busy' });
  });

  it('kesalahan tetap langsung gagal tanpa percobaan ulang', async () => {
    const { store, queue, classify, engine } = setup();
    classify.mockResolvedValue({ output: { summary: 'no urgency' } });
    await engine.process('r1');
    expect(store.end).toMatchObject({ status: 'FAILED', error: expect.stringContaining('was not found') as string });
    expect(queue.enqueue).not.toHaveBeenCalled();
  });

  it('pesan antrean ganda tidak menjalankan aksi dua kali', async () => {
    const { discord, engine } = setup();
    await Promise.all([engine.process('r1'), engine.process('r1')]);
    await engine.process('r1');
    expect(discord).toHaveBeenCalledTimes(1);
  });

  it('worker yang kehilangan kunci berhenti tanpa menulis', async () => {
    const { store, classify, discord, engine } = setup();
    classify.mockImplementation(() => {
      store.token = 'worker lain';
      return Promise.resolve({ output: { urgency: 'high' } });
    });
    await engine.process('r1');
    expect(store.steps.get('classify')?.status).toBe('RUNNING');
    expect(discord).not.toHaveBeenCalled();
  });

  it('error tak terduga tidak membocorkan isinya', async () => {
    const { store, classify, engine } = setup();
    classify.mockRejectedValue(new Error('password=rahasia'));
    vi.spyOn(engine['logger'], 'error').mockImplementation(() => undefined);
    await engine.process('r1');
    expect(store.steps.get('classify')).toMatchObject({ status: 'WAITING', error: 'Unexpected error' });
  });

  it('langkah yang terus terputus akhirnya gagal', async () => {
    const { store, classify, engine } = setup();
    store.steps.set('classify', {
      nodeId: 'classify',
      order: 1,
      attempts: MAX_ATTEMPTS,
      simulated: false,
      input: {},
      status: 'RUNNING',
    });
    await engine.process('r1');
    expect(classify).not.toHaveBeenCalled();
    expect(store.end).toMatchObject({ status: 'FAILED' });
  });
});
