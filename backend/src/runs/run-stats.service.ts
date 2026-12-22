import { Injectable } from '@nestjs/common';
import { aiDailyLimit, countAiSteps } from '../ai/ai-usage.js';
import type { CurrentMembership } from '../common/decorators/current-user.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';

export const STATS_DAYS = 14;
const TOP_WORKFLOWS = 5;

interface Row {
  day: string;
  workflowId: string;
  name: string;
  succeeded: number;
  failed: number;
  durationMs: number;
}

interface AiRow {
  day: string;
  steps: number;
  tokens: number;
}

/** Tanggal kalender (YYYY-MM-DD) untuk STATS_DAYS hari terakhir di zona waktu pengguna, terlama dulu. */
export function lastDays(now: Date, timeZone: string) {
  const today = new Date(new Intl.DateTimeFormat('en-CA', { timeZone }).format(now)); // tengah malam UTC
  return Array.from({ length: STATS_DAYS }, (_, i) => {
    const day = new Date(today);
    day.setUTCDate(day.getUTCDate() - (STATS_DAYS - 1 - i));
    return day.toISOString().slice(0, 10);
  });
}

/** Angka untuk grafik dashboard. Hanya eksekusi yang sudah selesai yang dihitung. */
@Injectable()
export class RunStatsService {
  constructor(private readonly prisma: PrismaService) {}

  async get({ workspaceId }: CurrentMembership, timeZone: string, now = new Date()) {
    const days = lastDays(now, timeZone);
    // Dikelompokkan di database, jadi yang dikirim paling banyak satu baris per hari per workflow.
    // createdAt disimpan sebagai UTC tanpa zona; diubah dulu ke zona waktu pengguna.
    const runs = this.prisma.$queryRaw<Row[]>`
      SELECT to_char(r."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone}, 'YYYY-MM-DD') AS day,
             w.id AS "workflowId",
             w.name,
             count(*) FILTER (WHERE r.status = 'SUCCEEDED')::int AS succeeded,
             count(*) FILTER (WHERE r.status = 'FAILED')::int AS failed,
             coalesce(sum(extract(epoch FROM r."finishedAt" - r."startedAt") * 1000), 0)::float8 AS "durationMs"
      FROM "Run" r
      JOIN "Workflow" w ON w.id = r."workflowId"
      WHERE r."workspaceId" = ${workspaceId}
        AND r.status IN ('SUCCEEDED', 'FAILED')
        AND r."createdAt" >= (${days[0]}::timestamp AT TIME ZONE ${timeZone}) AT TIME ZONE 'UTC'
      GROUP BY 1, 2, 3`;
    const aiSteps = this.prisma.$queryRaw<AiRow[]>`
      SELECT to_char(s."startedAt" AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone}, 'YYYY-MM-DD') AS day,
             count(*)::int AS steps,
             sum(s."aiTokens")::float8 AS tokens
      FROM "RunStep" s
      JOIN "Run" r ON r.id = s."runId"
      WHERE r."workspaceId" = ${workspaceId}
        AND s."aiTokens" IS NOT NULL
        AND s."startedAt" >= (${days[0]}::timestamp AT TIME ZONE ${timeZone}) AT TIME ZONE 'UTC'
      GROUP BY 1`;
    const [rows, aiRows, last24h] = await Promise.all([runs, aiSteps, countAiSteps(this.prisma, workspaceId)]);
    return { ...summarize(days, rows), ai: { days: fillDays(days, aiRows), last24h, limit: aiDailyLimit() } };
  }
}

export const fillDays = (days: string[], rows: AiRow[]) =>
  days.map((date) => {
    const { steps = 0, tokens = 0 } = rows.find((r) => r.day === date) ?? {};
    return { date, steps, tokens };
  });

const tally = (rows: Row[]) => ({
  succeeded: rows.reduce((n, r) => n + r.succeeded, 0),
  failed: rows.reduce((n, r) => n + r.failed, 0),
});

export function summarize(days: string[], rows: Row[]) {
  const totals = tally(rows);
  const finished = totals.succeeded + totals.failed;
  const workflows = [...new Set(rows.map((r) => r.workflowId))].map((id) => {
    const own = rows.filter((r) => r.workflowId === id);
    return { id, name: own[0].name, ...tally(own) };
  });
  return {
    // Hari tanpa eksekusi tetap dikirim sebagai nol agar sumbu waktunya tidak berlubang.
    days: days.map((date) => ({ date, ...tally(rows.filter((r) => r.day === date)) })),
    totals: {
      ...totals,
      averageMs: finished ? Math.round(rows.reduce((n, r) => n + r.durationMs, 0) / finished) : null,
    },
    workflows: workflows
      .sort((a, b) => b.succeeded + b.failed - (a.succeeded + a.failed) || a.name.localeCompare(b.name))
      .slice(0, TOP_WORKFLOWS),
  };
}
