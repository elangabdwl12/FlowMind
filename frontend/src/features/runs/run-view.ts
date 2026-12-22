import type { StepState } from '@/features/workflows/step-node';
import type { RunDetail, RunStep, StepStatus } from '@/lib/types';
import { isActive } from './run-status';

const STATE: Record<StepStatus, StepState> = {
  RUNNING: 'active',
  WAITING: 'waiting',
  SUCCEEDED: 'done',
  FAILED: 'failed',
};

/** Warna setiap langkah dan sambungan di kanvas menurut hasil eksekusi. */
export function canvasStates({ graph, steps, status }: Pick<RunDetail, 'graph' | 'steps' | 'status'>) {
  const byNode = new Map(steps.map((s) => [s.nodeId, s]));
  const states: Record<string, StepState> = {};
  for (const { id } of graph.nodes) {
    const step = byNode.get(id);
    if (step) states[id] = STATE[step.status];
    else if (!isActive({ status })) states[id] = 'skipped';
  }
  for (const { id, source, target, branch } of graph.edges) {
    const next = byNode.get(target);
    if (next && byNode.has(source) && (!branch || byNode.get(source)!.output?.result === branch)) {
      states[id] = STATE[next.status];
    }
  }
  return states;
}

/** Posisi putar terakhir yang mungkin: semua langkah yang diketahui sudah tampil dengan status aslinya. */
export const lastFrame = (steps: RunStep[]) => steps.length * 2 - 1;

/**
 * Banyak langkah selesai dalam beberapa milidetik, terlalu cepat untuk dilihat. Karena itu eksekusi
 * yang sedang berjalan diputar satu per satu: frame genap = langkah menyala, frame ganjil = hasilnya.
 * Statusnya tidak pernah mendahului server.
 */
export function atFrame(run: RunDetail, frame: number): RunDetail {
  if (frame >= lastFrame(run.steps)) return run;
  return {
    ...run,
    status: 'RUNNING',
    steps: run.steps
      .slice(0, Math.floor(frame / 2) + 1)
      .map((s, i) => (i * 2 === frame ? { ...s, status: 'RUNNING', output: null, error: null, finishedAt: null } : s)),
  };
}
