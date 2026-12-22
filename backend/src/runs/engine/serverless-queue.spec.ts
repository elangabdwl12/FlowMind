import type { RunStore } from './run-store.js';
import { ServerlessRunQueue } from './serverless-queue.js';

const waitUntil = vi.hoisted(() => vi.fn<(work: Promise<unknown>) => void>());
vi.mock('@vercel/functions', () => ({ waitUntil }));

describe('ServerlessRunQueue', () => {
  const queueWith = (stranded: string[] = []) =>
    new ServerlessRunQueue({ findStranded: () => Promise.resolve(stranded) } as unknown as RunStore);

  beforeEach(() => waitUntil.mockClear());

  it('platform menunggu sampai percobaan ulang yang ditambahkan di tengah jalan juga selesai', async () => {
    const queue = queueWith();
    const done: string[] = [];
    queue.consume(async (id) => {
      if (id === 'r1') await queue.enqueue('r1-lagi', 30);
      done.push(id);
    });
    await queue.enqueue('r1');
    expect(done).toEqual([]); // pemanggil langsung mendapat jawaban
    await waitUntil.mock.calls[0][0];
    expect(done).toEqual(['r1', 'r1-lagi']);
  });

  it('satu eksekusi yang rusak tidak menghentikan yang lain', async () => {
    const queue = queueWith(['r1', 'r2']);
    const handler = vi.fn((id: string) => (id === 'r1' ? Promise.reject(new Error('rusak')) : Promise.resolve()));
    queue.consume(handler);
    await queue.recover();
    await queue.idle();
    expect(handler.mock.calls).toEqual([['r1'], ['r2']]);
  });
});
