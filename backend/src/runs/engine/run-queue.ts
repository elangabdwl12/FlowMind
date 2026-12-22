import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { RunStore } from './run-store.js';

export type Handler = (runId: string) => Promise<void>;

/**
 * Antrean hanya membawa id eksekusi. Boleh mengirim id yang sama dua kali: kunci di database
 * memastikan satu eksekusi hanya dikerjakan satu worker.
 * Mesin tidak tahu antrean mana yang dipakai: server biasa atau serverless (serverless-queue.ts).
 */
export abstract class RunQueue {
  constructor(private readonly store: RunStore) {}

  abstract enqueue(runId: string, delayMs?: number): Promise<void>;
  abstract consume(handler: Handler): void;

  /** Kirim ulang eksekusi yang tertinggal, misalnya karena server mati di tengah jalan. */
  async recover() {
    try {
      for (const id of await this.store.findStranded()) await this.enqueue(id);
    } catch (e) {
      new Logger(RunQueue.name).error('Gagal mencari eksekusi yang tertinggal', e);
    }
  }
}

const SWEEP_MS = 15_000;

/** Antrean di memori proses untuk server yang selalu menyala (laptop, VPS). */
@Injectable()
export class LocalRunQueue extends RunQueue implements OnApplicationShutdown {
  private readonly logger = new Logger(LocalRunQueue.name);
  private readonly timers = new Set<NodeJS.Timeout>();
  private sweep?: NodeJS.Timeout;
  private handler?: Handler;

  constructor(store: RunStore) {
    super(store);
  }

  enqueue(runId: string, delayMs = 0) {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      this.handler?.(runId).catch((e: unknown) => this.logger.error(`Eksekusi ${runId} terhenti`, e));
    }, delayMs);
    this.timers.add(timer);
    return Promise.resolve();
  }

  /** Mulai menerima pekerjaan. Isi memori hilang saat server mati, jadi yang tertinggal dicari di database. */
  consume(handler: Handler) {
    this.handler = handler;
    void this.recover();
    this.sweep = setInterval(() => void this.recover(), SWEEP_MS);
  }

  onApplicationShutdown() {
    clearInterval(this.sweep);
    this.timers.forEach(clearTimeout);
  }
}
