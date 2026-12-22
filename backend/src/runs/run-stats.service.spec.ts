import { fillDays, lastDays, STATS_DAYS, summarize } from './run-stats.service.js';

describe('lastDays', () => {
  it('mengikuti hari kalender pengguna, bukan UTC', () => {
    const now = new Date('2026-12-22T18:00:00Z'); // sudah 23 Desember di Jakarta
    expect(lastDays(now, 'UTC').at(-1)).toBe('2026-12-22');
    expect(lastDays(now, 'Asia/Jakarta').at(-1)).toBe('2026-12-23');
  });

  it('berurutan dan melewati pergantian bulan', () => {
    const days = lastDays(new Date('2027-01-02T00:00:00Z'), 'UTC');
    expect(days).toHaveLength(STATS_DAYS);
    expect(days[0]).toBe('2026-12-20');
  });
});

describe('fillDays', () => {
  it('hari tanpa AI menjadi nol', () => {
    expect(fillDays(['2026-12-21', '2026-12-22'], [{ day: '2026-12-22', steps: 2, tokens: 90 }])).toEqual([
      { date: '2026-12-21', steps: 0, tokens: 0 },
      { date: '2026-12-22', steps: 2, tokens: 90 },
    ]);
  });
});

describe('summarize', () => {
  const row = (day: string, workflowId: string, succeeded: number, failed: number) => ({
    day,
    workflowId,
    name: workflowId,
    succeeded,
    failed,
    durationMs: (succeeded + failed) * 2000,
  });

  it('menjumlahkan per hari dan per workflow, dan mengisi hari kosong dengan nol', () => {
    const days = ['2026-12-20', '2026-12-21', '2026-12-22'];
    const stats = summarize(days, [row(days[0], 'a', 1, 1), row(days[2], 'a', 1, 0), row(days[2], 'b', 4, 0)]);
    expect(stats.days.map((d) => [d.succeeded, d.failed])).toEqual([
      [1, 1],
      [0, 0],
      [5, 0],
    ]);
    expect(stats.totals).toEqual({ succeeded: 6, failed: 1, averageMs: 2000 });
    expect(stats.workflows.map((w) => w.id)).toEqual(['b', 'a']);
  });

  it('tanpa eksekusi, rata-rata durasi kosong', () => {
    expect(summarize([], []).totals).toEqual({ succeeded: 0, failed: 0, averageMs: null });
  });
});
