import { Injectable } from '@nestjs/common';
import { RunQueue } from '../runs/engine/run-queue.js';
import { Scheduler } from './scheduler.js';

/** Pekerjaan berkala. Server yang selalu menyala melakukannya dengan timer sendiri; serverless dipanggil dari luar. */
@Injectable()
export class Maintenance {
  constructor(
    private readonly scheduler: Scheduler,
    private readonly queue: RunQueue,
  ) {}

  async tick() {
    await Promise.all([this.scheduler.tick(), this.queue.recover()]);
  }
}
