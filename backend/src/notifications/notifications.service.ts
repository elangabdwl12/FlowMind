import { Injectable } from '@nestjs/common';
import type { CurrentMembership } from '../common/decorators/current-user.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { FAILURE_NOTICE } from '../runs/engine/run-store.js';
import type { StepContext, StepResult } from '../runs/engine/step.js';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async list({ workspaceId, userId }: CurrentMembership) {
    const [rows, unread] = await Promise.all([
      this.prisma.notification.findMany({
        where: { workspaceId, userId },
        orderBy: { createdAt: 'desc' },
        take: 15,
        select: { id: true, title: true, body: true, runId: true, nodeId: true, readAt: true, createdAt: true },
      }),
      this.prisma.notification.count({ where: { workspaceId, userId, readAt: null } }),
    ]);
    const items = rows.map(({ nodeId, ...row }) => ({ ...row, failed: nodeId === FAILURE_NOTICE }));
    return { items, unread };
  }

  async markAllRead({ workspaceId, userId }: CurrentMembership) {
    await this.prisma.notification.updateMany({
      where: { workspaceId, userId, readAt: null },
      data: { readAt: new Date() },
    });
  }

  /** Langkah "In-app notification": satu pemberitahuan untuk setiap anggota workspace. */
  async fromStep({ run, node, data }: StepContext): Promise<StepResult> {
    const members = await this.prisma.membership.findMany({
      where: { workspaceId: run.workspaceId },
      select: { userId: true },
    });
    await this.prisma.notification.createMany({
      data: members.map(({ userId }) => ({
        workspaceId: run.workspaceId,
        userId,
        runId: run.id,
        nodeId: node.id,
        title: run.workflowName,
        body: String(data.summary ?? data.message ?? '').slice(0, 500),
      })),
      skipDuplicates: true, // langkah ini bisa terulang jika server mati tepat setelah menulis
    });
    return { output: { notified: members.length } };
  }
}
