import type { PrismaService } from '../prisma/prisma.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Batas langkah AI sungguhan per workspace dalam 24 jam terakhir. */
export const aiDailyLimit = () => Number(process.env.AI_DAILY_LIMIT || 200);

/** Hanya langkah AI sungguhan yang berhasil yang mencatat token. */
export const countAiSteps = (prisma: PrismaService, workspaceId: string) =>
  prisma.runStep.count({
    where: { aiTokens: { not: null }, startedAt: { gte: new Date(Date.now() - DAY_MS) }, run: { workspaceId } },
  });
