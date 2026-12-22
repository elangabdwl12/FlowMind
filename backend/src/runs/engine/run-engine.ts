import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { TRIGGER_NODES, type NodeType, type WorkflowNode } from '../../workflows/graph.js';
import { RunQueue } from './run-queue.js';
import { LockLostError, RunStore, type ClaimedRun, type RunEnd } from './run-store.js';
import { StepError, type StepData, type StepExecutor, type StepResult } from './step.js';

export type Executors = Record<NodeType, StepExecutor>;
export const EXECUTORS = Symbol('EXECUTORS');

export const MAX_ATTEMPTS = 3;
/** Jeda sebelum percobaan berikutnya: 2 detik, lalu 8 detik. Makin lama agar layanan sempat pulih. */
export const retryDelay = (attempt: number) => 2_000 * 4 ** (attempt - 1);

/**
 * setTimeout bisa bangun sedikit sebelum waktunya. Tanpa jeda ini eksekusi dianggap "belum waktunya",
 * lalu baru ditemukan lagi oleh pemeriksaan berkala belasan detik kemudian.
 */
const WAKE_MARGIN_MS = 50;

const STEP_TIMEOUT_MS = 20_000;
/** Setelah waktu ini, sisa langkah dilanjutkan lewat pesan antrean baru (fungsi serverless punya batas waktu). */
const BUDGET_MS = 120_000;

/**
 * Mesin workflow. Berjalan dari pemicu mengikuti sambungan, satu langkah setiap kali.
 * Hasil tiap langkah disimpan sebelum lanjut, jadi eksekusi yang terputus diteruskan
 * dari langkah terakhir yang berhasil, bukan diulang dari awal.
 */
@Injectable()
export class RunEngine implements OnModuleInit {
  private readonly logger = new Logger(RunEngine.name);

  constructor(
    private readonly store: RunStore,
    private readonly queue: RunQueue,
    @Inject(EXECUTORS) private readonly executors: Executors,
  ) {}

  onModuleInit() {
    this.queue.consume((runId) => this.process(runId));
  }

  async process(runId: string) {
    const token = randomUUID();
    const run = await this.store.claim(runId, token);
    if (!run) return;
    try {
      const end = await this.walk(run, token);
      await this.store.release(runId, token, end);
      if (end.status === 'WAITING' || end.status === 'QUEUED') {
        await this.queue.enqueue(
          runId,
          end.nextAttemptAt ? end.nextAttemptAt.getTime() - Date.now() + WAKE_MARGIN_MS : 0,
        );
      }
    } catch (e) {
      // Kunci hilang = worker lain sudah mengambil alih. Selain itu biarkan antrean mencatatnya;
      // eksekusi diambil lagi setelah kunci kedaluwarsa.
      if (!(e instanceof LockLostError)) throw e;
    }
  }

  private async walk(run: ClaimedRun, token: string): Promise<RunEnd> {
    const startedAt = Date.now();
    const nodes = new Map(run.graph.nodes.map((n) => [n.id, n]));
    const saved = new Map(run.steps.map((s) => [s.nodeId, s]));
    let node = run.graph.nodes.find((n) => n.type in TRIGGER_NODES);
    let data: StepData = {};

    for (let order = 0; node; order++) {
      const previous = saved.get(node.id);
      let output = previous?.status === 'SUCCEEDED' ? previous.output : null;

      if (!output) {
        if (Date.now() - startedAt > BUDGET_MS) return { status: 'QUEUED' };
        const attempts = (previous?.attempts ?? 0) + 1;
        // Percobaan terakhir pun terputus (server mati di tengah langkah): jangan diulang tanpa akhir.
        if (attempts > MAX_ATTEMPTS) {
          const error = 'This step was interrupted too many times';
          await this.store.endStep(run.id, token, node.id, { status: 'FAILED', error });
          return { status: 'FAILED', error };
        }

        const { simulated: rule = false } = this.executors[node.type];
        const simulated = typeof rule === 'function' ? rule(node) : rule;
        await this.store.startStep(run.id, token, { nodeId: node.id, order, attempts, simulated, input: data });
        let aiTokens: number | undefined;
        try {
          ({ output, aiTokens } = await this.execute(run, node, data, attempts));
        } catch (e) {
          const { message, retryable } = this.toStepError(e);
          const retry = retryable && attempts < MAX_ATTEMPTS;
          await this.store.endStep(run.id, token, node.id, { status: retry ? 'WAITING' : 'FAILED', error: message });
          return retry
            ? { status: 'WAITING', nextAttemptAt: new Date(Date.now() + retryDelay(attempts)) }
            : { status: 'FAILED', error: message };
        }
        await this.store.endStep(run.id, token, node.id, { status: 'SUCCEEDED', output, aiTokens });
      }

      const branch = node.type === 'logic.condition' ? output.result : undefined;
      // Hasil kondisi hanya memilih jalan, tidak ikut menimpa data untuk langkah berikutnya.
      if (!branch) data = { ...data, ...output };
      const current: WorkflowNode = node;
      const next = run.graph.edges.find((e) => e.source === current.id && e.branch === branch);
      node = next && nodes.get(next.target);
    }
    return { status: 'SUCCEEDED' };
  }

  private async execute(run: ClaimedRun, node: WorkflowNode, data: StepData, attempt: number): Promise<StepResult> {
    if (node.type in TRIGGER_NODES) return { output: run.input };
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new StepError('This step took too long', true)), STEP_TIMEOUT_MS);
    });
    try {
      return await Promise.race([this.executors[node.type].execute({ node, data, attempt, run }), timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  /** Error tak terduga dicatat di log server; pengguna hanya melihat pesan umum. */
  private toStepError(e: unknown) {
    if (e instanceof StepError) return e;
    this.logger.error('Langkah gagal karena error tak terduga', e);
    return new StepError('Unexpected error', true);
  }
}
