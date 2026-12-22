import { setTimeout as sleep } from 'node:timers/promises';
import { Injectable, Logger } from '@nestjs/common';
import { waitUntil } from '@vercel/functions';
import { type Handler, RunQueue } from './run-queue.js';
import { RunStore } from './run-store.js';

/**
 * Antrean untuk fungsi serverless, yang dibekukan begitu jawabannya terkirim. waitUntil meminta platform
 * menunggu sampai eksekusinya selesai, termasuk jeda sebelum percobaan ulang.
 * Jika fungsi tetap mati di tengah jalan tidak ada yang hilang: eksekusi tersimpan di database dan diambil recover().
 */
@Injectable()
export class ServerlessRunQueue extends RunQueue {
  private readonly logger = new Logger(ServerlessRunQueue.name);
  private readonly pending = new Set<Promise<void>>();
  private handler?: Handler;

  constructor(store: RunStore) {
    super(store);
  }

  enqueue(runId: string, delayMs = 0) {
    const work: Promise<void> = sleep(delayMs)
      .then(() => this.handler?.(runId))
      .catch((e: unknown) => this.logger.error(`Eksekusi ${runId} terhenti`, e))
      .finally(() => this.pending.delete(work));
    this.pending.add(work);
    waitUntil(this.idle());
    return Promise.resolve();
  }

  consume(handler: Handler) {
    this.handler = handler;
  }

  /** Selesai jika semua pekerjaan selesai, termasuk percobaan ulang yang baru ditambahkan di tengah jalan. */
  async idle() {
    while (this.pending.size) await Promise.all(this.pending);
  }
}
