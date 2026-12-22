import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentMembership } from '../common/decorators/current-user.decorator.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { WorkflowGraph } from '../workflows/graph.js';
import { setupProblem } from '../workflows/step-config.js';
import { graphProblem } from '../workflows/validate-graph.js';
import { canManageWorkflow } from '../workflows/workflow-rules.js';
import type { StepData } from './engine/step.js';
import type { ListRunsDto, StartRunDto } from './dto/run.dto.js';
import { toStepData } from './step-data.js';
import { RunQueue } from './engine/run-queue.js';

export const PAGE_SIZE = 20;

const summarySelect = {
  id: true,
  status: true,
  source: true,
  error: true,
  createdAt: true,
  startedAt: true,
  finishedAt: true,
  workflow: { select: { id: true, name: true, trigger: true, createdById: true } },
  startedBy: { select: { id: true, name: true } },
} as const satisfies Prisma.RunSelect;

type SummaryRow = Prisma.RunGetPayload<{ select: typeof summarySelect }>;

/** Semua anggota boleh membaca riwayat; menjalankan mengikuti hak ubah workflow. */
@Injectable()
export class RunsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: RunQueue,
  ) {}

  /** Catat eksekusi dulu, baru kirim ke antrean. Pemanggil langsung mendapat jawaban tanpa menunggu selesai. */
  async start(actor: CurrentMembership, workflowId: string, dto: StartRunDto) {
    const workflow = await this.prisma.workflow.findFirst({
      where: { id: workflowId, workspaceId: actor.workspaceId },
      select: { draftGraph: true, createdById: true },
    });
    if (!workflow) throw new NotFoundException('Workflow not found');
    if (!canManageWorkflow(actor, workflow)) {
      throw new ForbiddenException('Members can only run workflows they created');
    }
    const graph = workflow.draftGraph as unknown as WorkflowGraph;
    const problem = graphProblem(graph) ?? setupProblem(graph);
    if (problem) throw new BadRequestException(problem);

    const run = await this.prisma.run.create({
      data: {
        workspaceId: actor.workspaceId,
        workflowId,
        startedById: actor.userId,
        source: 'MANUAL',
        graph: workflow.draftGraph as Prisma.InputJsonValue,
        input: { ...toStepData(dto.data), ...(dto.message && { message: dto.message }) },
        testFailure: dto.testFailure,
      },
      select: summarySelect,
    });
    await this.queue.enqueue(run.id);
    return this.toSummary(actor, run);
  }

  /** Dimulai webhook atau jadwal: memakai versi yang diterbitkan, bukan draf yang mungkin sedang diedit. */
  async startPublished(
    { id, workspaceId, publishedGraph }: { id: string; workspaceId: string; publishedGraph: Prisma.JsonValue },
    source: 'WEBHOOK' | 'SCHEDULE',
    input: StepData,
    db: Prisma.TransactionClient = this.prisma,
  ) {
    return db.run.create({
      data: { workspaceId, workflowId: id, source, graph: publishedGraph as Prisma.InputJsonValue, input },
      select: { id: true },
    });
  }

  enqueue(runId: string) {
    return this.queue.enqueue(runId);
  }

  async list(actor: CurrentMembership, { workflowId, status, source, since, before }: ListRunsDto) {
    const rows = await this.prisma.run.findMany({
      where: {
        workspaceId: actor.workspaceId,
        workflowId,
        status: status === 'ACTIVE' ? { in: ['QUEUED', 'RUNNING', 'WAITING'] } : status,
        source,
        createdAt: { gte: since, lt: before },
      },
      orderBy: { createdAt: 'desc' },
      take: PAGE_SIZE + 1, // satu ekstra untuk tahu apakah masih ada halaman berikutnya
      select: summarySelect,
    });
    return {
      items: rows.slice(0, PAGE_SIZE).map((row) => this.toSummary(actor, row)),
      hasMore: rows.length > PAGE_SIZE,
    };
  }

  async get(actor: CurrentMembership, id: string) {
    const row = await this.prisma.run.findFirst({
      where: { id, workspaceId: actor.workspaceId },
      select: {
        ...summarySelect,
        graph: true,
        input: true,
        testFailure: true,
        nextAttemptAt: true,
        steps: { orderBy: { order: 'asc' }, omit: { id: true, runId: true } },
      },
    });
    if (!row) throw new NotFoundException('Run not found');
    const { graph, input, testFailure, nextAttemptAt, steps, ...summary } = row;
    return { ...this.toSummary(actor, summary), graph, input, testFailure, nextAttemptAt, steps };
  }

  private toSummary(actor: CurrentMembership, { workflow: { createdById, ...workflow }, ...run }: SummaryRow) {
    return { ...run, workflow, canRun: canManageWorkflow(actor, { createdById }) };
  }
}
