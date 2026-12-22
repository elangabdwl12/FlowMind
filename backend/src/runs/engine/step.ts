import type { TestFailure } from '../../generated/prisma/enums.js';
import type { WorkflowNode } from '../../workflows/graph.js';

/** Data yang mengalir antar langkah: gabungan hasil semua langkah sebelumnya. */
export type StepData = Record<string, string | number | boolean>;

export interface StepContext {
  node: WorkflowNode;
  data: StepData;
  attempt: number;
  run: { id: string; workspaceId: string; workflowName: string; testFailure: TestFailure | null };
}

export interface StepResult {
  output: StepData;
  /** Hanya untuk kondisi: cabang yang dipilih. */
  branch?: 'yes' | 'no';
  /** Hanya untuk langkah AI sungguhan. */
  aiTokens?: number;
}

export interface StepExecutor {
  /** true = belum terhubung ke layanan asli; ditandai di riwayat agar tidak disangka sungguhan. */
  simulated?: boolean | ((node: WorkflowNode) => boolean);
  execute(ctx: StepContext): StepResult | Promise<StepResult>;
}

/**
 * Kegagalan yang pesannya boleh dilihat pengguna.
 * retryable = kemungkinan sementara (jaringan, layanan sibuk), jadi layak dicoba lagi.
 */
export class StepError extends Error {
  constructor(
    message: string,
    readonly retryable = false,
  ) {
    super(message);
  }
}
