import { Injectable, Logger } from '@nestjs/common';
import { isDemoMode } from '../common/guards/demo-mode.guard.js';
import { resetDemoIfMissed } from '../demo/reset-demo.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RunQueue } from '../runs/engine/run-queue.js';
import { Scheduler } from './scheduler.js';

/** Pekerjaan berkala. Server yang selalu menyala melakukannya dengan timer sendiri; serverless dipanggil dari luar. */
@Injectable()
export class Maintenance {
  private readonly logger = new Logger(Maintenance.name);

  constructor(
    private readonly scheduler: Scheduler,
    private readonly queue: RunQueue,
    private readonly prisma: PrismaService,
  ) {}

  async tick() {
    if (isDemoMode()) await this.resetIfMissed();
    await Promise.all([this.scheduler.tick(), this.queue.recover()]);
  }

  private async resetIfMissed() {
    try {
      if (await resetDemoIfMissed(this.prisma))
        this.logger.warn('Reset harian terlewat, data demo dikembalikan sekarang');
    } catch (e) {
      this.logger.error('Gagal mengembalikan data demo', e);
    }
  }
}
