import { Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { isServerless } from '../config/env.js';
import type { Workflow } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RunsService } from '../runs/runs.service.js';
import type { WorkflowGraph } from '../workflows/graph.js';
import { nextRunOf } from '../workflows/next-run.js';

const TICK_MS = 10_000;
/** Server yang baru menyala masih menjalankan jadwal yang terlewat, tetapi tidak yang sudah basi. */
export const LATE_LIMIT_MS = 60 * 60_000;

/**
 * Menjalankan jadwal yang sudah waktunya. Gilirannya tersimpan di database (nextRunAt), jadi tidak hilang
 * saat server dimatikan. Untuk server yang selalu menyala; di serverless, tick() dipanggil dari luar (maintenance.ts).
 */
@Injectable()
export class Scheduler implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(Scheduler.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly runs: RunsService,
  ) {}

  onModuleInit() {
    if (isServerless()) return;
    this.timer = setInterval(() => void this.tick(), TICK_MS);
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  async tick(now = new Date()) {
    try {
      const due = await this.prisma.workflow.findMany({
        where: { status: 'ACTIVE', nextRunAt: { lte: now } },
        orderBy: { nextRunAt: 'asc' },
        take: 100,
      });
      for (const workflow of due) await this.start(workflow, now);
    } catch (e) {
      this.logger.error('Gagal memeriksa jadwal', e);
    }
  }

  /**
   * Giliran berikutnya dan eksekusinya dicatat dalam satu transaksi. Syarat nextRunAt memastikan hanya satu
   * server yang mendapat giliran ini, jadi jadwal tidak pernah berjalan dua kali.
   */
  private async start(workflow: Workflow, now: Date) {
    const { id, nextRunAt, publishedGraph, timeZone, updatedAt } = workflow;
    const run = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.workflow.updateMany({
        where: { id, status: 'ACTIVE', nextRunAt },
        data: {
          nextRunAt: nextRunOf(publishedGraph as unknown as WorkflowGraph, timeZone ?? 'UTC', now),
          updatedAt, // berjalan otomatis bukan "baru diubah"
        },
      });
      if (count === 0 || now.getTime() - nextRunAt!.getTime() > LATE_LIMIT_MS) return null;
      return this.runs.startPublished(workflow, 'SCHEDULE', {}, tx);
    });
    if (run) await this.runs.enqueue(run.id);
  }
}
