import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import type { RunStatus, StepStatus, TestFailure } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { WorkflowGraph } from '../../workflows/graph.js';
import type { StepData } from './step.js';

export interface ClaimedRun {
  id: string;
  workspaceId: string;
  workflowName: string;
  graph: WorkflowGraph;
  input: StepData;
  testFailure: TestFailure | null;
  steps: { nodeId: string; status: StepStatus; attempts: number; output: StepData | null }[];
}

export interface StepStart {
  nodeId: string;
  order: number;
  attempts: number;
  simulated: boolean;
  input: StepData;
}

export interface StepEnd {
  status: Exclude<StepStatus, 'RUNNING'>;
  output?: StepData;
  aiTokens?: number;
  error?: string;
}

export interface RunEnd {
  status: Exclude<RunStatus, 'RUNNING'>;
  error?: string;
  nextAttemptAt?: Date;
}

/** Kunci sudah diambil worker lain. Worker yang menerima ini harus berhenti tanpa menulis apa pun. */
export class LockLostError extends Error {}

/** Mengisi nodeId pada notifikasi kegagalan, yang tidak berasal dari langkah tertentu. */
export const FAILURE_NOTICE = 'run-failed';

export const LOCK_MS = 60_000;
const lockEnd = () => new Date(Date.now() + LOCK_MS);

/** Penyimpanan yang dibutuhkan mesin. Dipisah agar mesin bisa diuji tanpa database. */
export abstract class RunStore {
  /** Ambil dan kunci eksekusi. null = sudah selesai, belum waktunya, atau sedang dipegang worker lain. */
  abstract claim(runId: string, token: string): Promise<ClaimedRun | null>;
  abstract startStep(runId: string, token: string, step: StepStart): Promise<void>;
  abstract endStep(runId: string, token: string, nodeId: string, end: StepEnd): Promise<void>;
  /** Simpan status akhir (atau WAITING/QUEUED) lalu lepaskan kunci. */
  abstract release(runId: string, token: string, end: RunEnd): Promise<void>;
  /** Eksekusi yang seharusnya berjalan tetapi tidak dipegang siapa pun, misalnya setelah server mati. */
  abstract findStranded(): Promise<string[]>;
}

const json = (value: StepData) => value as Prisma.InputJsonValue;

@Injectable()
export class PrismaRunStore extends RunStore {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async claim(runId: string, token: string) {
    const now = new Date();
    // Satu UPDATE bersyarat: jika dua worker datang bersamaan, database hanya memenangkan salah satunya.
    const { count } = await this.prisma.run.updateMany({
      where: { id: runId, ...claimable(now) },
      data: { status: 'RUNNING', lockToken: token, lockedUntil: lockEnd(), nextAttemptAt: null },
    });
    if (count === 0) return null;
    await this.prisma.run.updateMany({ where: { id: runId, startedAt: null }, data: { startedAt: now } });
    const run = await this.prisma.run.findUniqueOrThrow({
      where: { id: runId },
      include: { steps: true, workflow: { select: { name: true } } },
    });
    return {
      id: run.id,
      workspaceId: run.workspaceId,
      workflowName: run.workflow.name,
      graph: run.graph as unknown as WorkflowGraph,
      input: run.input as StepData,
      testFailure: run.testFailure,
      steps: run.steps.map((s) => ({ ...s, output: s.output as StepData | null })),
    };
  }

  async startStep(runId: string, token: string, { nodeId, input, ...step }: StepStart) {
    const data = { ...step, input: json(input), status: 'RUNNING' as const, startedAt: new Date(), finishedAt: null };
    await this.whileLocked(runId, token, { lockedUntil: lockEnd() }, (tx) =>
      tx.runStep.upsert({
        where: { runId_nodeId: { runId, nodeId } },
        create: { runId, nodeId, ...data },
        update: { ...data, error: null },
      }),
    );
  }

  async endStep(runId: string, token: string, nodeId: string, { status, output, aiTokens, error }: StepEnd) {
    await this.whileLocked(runId, token, { lockedUntil: lockEnd() }, (tx) =>
      tx.runStep.update({
        where: { runId_nodeId: { runId, nodeId } },
        data: { status, output: output && json(output), aiTokens, error: error ?? null, finishedAt: new Date() },
      }),
    );
  }

  async release(runId: string, token: string, { status, error, nextAttemptAt }: RunEnd) {
    const finished = status === 'SUCCEEDED' || status === 'FAILED';
    await this.whileLocked(
      runId,
      token,
      {
        status,
        error: error ?? null,
        nextAttemptAt: nextAttemptAt ?? null,
        finishedAt: finished ? new Date() : null,
        lockToken: null,
        lockedUntil: null,
      },
      status === 'FAILED' ? (tx) => this.notifyFailure(tx, runId, error ?? '') : undefined,
    );
  }

  /**
   * Eksekusi otomatis yang gagal tidak dilihat siapa pun, jadi pembuat workflow diberi tahu (atau Owner jika
   * pembuatnya sudah keluar). Hanya kegagalan pertama setelah berhasil, agar kotak masuk tidak dibanjiri.
   */
  private async notifyFailure(tx: Prisma.TransactionClient, runId: string, error: string) {
    const run = await tx.run.findUniqueOrThrow({
      where: { id: runId },
      select: { workspaceId: true, workflowId: true, source: true, createdAt: true, workflow: true },
    });
    if (run.source === 'MANUAL') return;
    const previous = await tx.run.findFirst({
      where: {
        workflowId: run.workflowId,
        source: { not: 'MANUAL' },
        status: { in: ['SUCCEEDED', 'FAILED'] },
        createdAt: { lt: run.createdAt },
      },
      orderBy: { createdAt: 'desc' },
      select: { status: true },
    });
    if (previous?.status === 'FAILED') return;

    const members = await tx.membership.findMany({ where: { workspaceId: run.workspaceId } });
    const creator = members.filter((m) => m.userId === run.workflow.createdById);
    const recipients = creator.length ? creator : members.filter((m) => m.role === 'OWNER');
    await tx.notification.createMany({
      data: recipients.map(({ userId }) => ({
        workspaceId: run.workspaceId,
        userId,
        runId,
        nodeId: FAILURE_NOTICE,
        title: run.workflow.name,
        body: error,
      })),
      skipDuplicates: true,
    });
  }

  async findStranded() {
    const rows = await this.prisma.run.findMany({
      where: claimable(new Date()),
      select: { id: true },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
    return rows.map((r) => r.id);
  }

  /** Tulis hanya jika kunci masih milik token ini; perubahan run dan langkah masuk dalam satu transaksi. */
  private async whileLocked(
    runId: string,
    token: string,
    data: Prisma.RunUpdateManyMutationInput,
    write?: (tx: Prisma.TransactionClient) => Promise<unknown>,
  ) {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.run.updateMany({ where: { id: runId, lockToken: token }, data });
      if (count === 0) throw new LockLostError();
      await write?.(tx);
    });
  }
}

const claimable = (now: Date): Prisma.RunWhereInput => ({
  OR: [
    { status: 'QUEUED' },
    { status: 'WAITING', nextAttemptAt: { lte: now } },
    { status: 'RUNNING', lockedUntil: { lt: now } },
  ],
});
