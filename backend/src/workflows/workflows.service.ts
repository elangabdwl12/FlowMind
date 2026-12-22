import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CurrentMembership } from '../common/decorators/current-user.decorator.js';
import { SecretBox } from '../common/crypto/secret-box.js';
import { ConnectionsService } from '../connections/connections.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateWorkflowDto, PublishDto, SaveGraphDto, UpdateWorkflowDto } from './dto/workflow.dto.js';
import { stepTypes, triggerOf, type WorkflowGraph } from './graph.js';
import { nextRunOf } from './next-run.js';
import { publishProblem, setupProblem, withKnownConfig } from './step-config.js';
import { webhookToken } from './webhook-token.js';
import { BLANK_GRAPH, TEMPLATES } from './templates.js';
import { graphProblem } from './validate-graph.js';
import { canManageWorkflow, copyName } from './workflow-rules.js';

const workflowSelect = {
  id: true,
  name: true,
  description: true,
  status: true,
  trigger: true,
  draftGraph: true,
  draftRevision: true,
  publishedRevision: true,
  timeZone: true,
  nextRunAt: true,
  webhookVersion: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
  createdBy: { select: { id: true, name: true } },
} as const satisfies Prisma.WorkflowSelect;

type WorkflowRow = Prisma.WorkflowGetPayload<{ select: typeof workflowSelect }>;

/** Rem agar satu akun tidak bisa memenuhi database. */
const MAX_WORKFLOWS = 200;

const toJson = (graph: WorkflowGraph) => graph as unknown as Prisma.InputJsonValue;
const toGraph = (json: Prisma.JsonValue) => json as unknown as WorkflowGraph;

/** Setiap query menyertakan workspaceId, jadi id milik workspace lain selalu dijawab 404. */
@Injectable()
export class WorkflowsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly connections: ConnectionsService,
    private readonly box: SecretBox,
  ) {}

  async list(actor: CurrentMembership) {
    const rows = await this.prisma.workflow.findMany({
      where: { workspaceId: actor.workspaceId },
      orderBy: { updatedAt: 'desc' },
      select: workflowSelect,
    });
    return rows.map((row) => this.toSummary(actor, row));
  }

  async get(actor: CurrentMembership, id: string) {
    const row = await this.find(actor.workspaceId, id);
    const summary = this.toSummary(actor, row);
    // Siapa pun yang memegang alamat ini bisa menjalankan workflow, jadi hanya pengelolanya yang melihat.
    const webhookPath = summary.canManage ? `/api/hooks/${webhookToken(this.box, row)}` : null;
    return { ...summary, graph: toGraph(row.draftGraph), webhookPath };
  }

  async create(actor: CurrentMembership, dto: CreateWorkflowDto) {
    const graph = TEMPLATES.find((t) => t.key === dto.templateKey)?.graph ?? BLANK_GRAPH;
    return this.insert(actor, dto.name, dto.description || null, graph);
  }

  async update(actor: CurrentMembership, id: string, dto: UpdateWorkflowDto) {
    await this.findManageable(actor, id);
    const row = await this.prisma.workflow.update({
      where: { id, workspaceId: actor.workspaceId },
      // description undefined = tidak diubah; string kosong = dihapus.
      data: { name: dto.name, description: dto.description === '' ? null : dto.description },
      select: workflowSelect,
    });
    return this.toSummary(actor, row);
  }

  /**
   * Simpan susunan langkah dari Builder. dto.revision adalah nomor yang terakhir dilihat pengirim:
   * jika sudah berubah, orang lain menyimpan lebih dulu dan pekerjaannya tidak boleh tertimpa.
   */
  async saveGraph(actor: CurrentMembership, id: string, dto: SaveGraphDto) {
    await this.findManageable(actor, id);
    const graph = withKnownConfig(dto);
    const problem = graphProblem(graph);
    if (problem) throw new BadRequestException(problem);

    const { count } = await this.prisma.workflow.updateMany({
      where: { id, workspaceId: actor.workspaceId, draftRevision: dto.revision },
      data: { draftGraph: toJson(graph), trigger: triggerOf(graph), draftRevision: { increment: 1 } },
    });
    if (count === 0) throw new ConflictException('This workflow was changed somewhere else');
    return this.get(actor, id);
  }

  /**
   * Terbitkan draf: susunannya disalin menjadi versi yang dijalankan webhook dan jadwal.
   * dto.revision memastikan yang terbit adalah susunan yang sedang dilihat pengirim.
   */
  async publish(actor: CurrentMembership, id: string, dto: PublishDto) {
    const { draftGraph } = await this.findManageable(actor, id);
    const graph = toGraph(draftGraph);
    if (triggerOf(graph) === 'MANUAL') {
      throw new BadRequestException('A workflow that starts manually has nothing to publish. Use Run');
    }
    const problem = graphProblem(graph) ?? setupProblem(graph) ?? publishProblem(graph);
    if (problem) throw new BadRequestException(problem);
    if (!(await this.connections.allExist(actor.workspaceId, graph))) {
      throw new BadRequestException('The connection used by this step no longer exists');
    }

    const { count } = await this.prisma.workflow.updateMany({
      where: { id, workspaceId: actor.workspaceId, draftRevision: dto.revision },
      data: {
        status: 'ACTIVE',
        publishedGraph: toJson(graph),
        publishedRevision: dto.revision,
        timeZone: dto.timeZone,
        nextRunAt: nextRunOf(graph, dto.timeZone),
      },
    });
    if (count === 0) throw new ConflictException('This workflow was changed somewhere else');
    return this.get(actor, id);
  }

  async pause(actor: CurrentMembership, id: string) {
    await this.findManageable(actor, id);
    await this.prisma.workflow.updateMany({
      where: { id, workspaceId: actor.workspaceId, status: 'ACTIVE' },
      data: { status: 'PAUSED', nextRunAt: null },
    });
    return this.get(actor, id);
  }

  /** Lanjutkan versi yang terakhir diterbitkan. Draf yang belum terbit tidak ikut aktif. */
  async resume(actor: CurrentMembership, id: string) {
    await this.findManageable(actor, id);
    const { publishedGraph, timeZone } = await this.prisma.workflow.findUniqueOrThrow({
      where: { id, workspaceId: actor.workspaceId },
      select: { publishedGraph: true, timeZone: true },
    });
    if (!publishedGraph) throw new BadRequestException('Publish this workflow first');
    await this.prisma.workflow.updateMany({
      where: { id, workspaceId: actor.workspaceId, status: 'PAUSED' },
      data: { status: 'ACTIVE', nextRunAt: nextRunOf(toGraph(publishedGraph), timeZone ?? 'UTC') },
    });
    return this.get(actor, id);
  }

  /** Alamat baru; alamat lama langsung tidak berlaku. */
  async replaceWebhookAddress(actor: CurrentMembership, id: string) {
    await this.findManageable(actor, id);
    await this.prisma.workflow.update({
      where: { id, workspaceId: actor.workspaceId },
      data: { webhookVersion: { increment: 1 } },
    });
    return this.get(actor, id);
  }

  /** Salinan selalu menjadi draf milik orang yang menduplikat. */
  async duplicate(actor: CurrentMembership, id: string) {
    const source = await this.find(actor.workspaceId, id);
    return this.insert(actor, copyName(source.name), source.description, toGraph(source.draftGraph));
  }

  async remove(actor: CurrentMembership, id: string) {
    await this.findManageable(actor, id);
    await this.prisma.workflow.delete({ where: { id, workspaceId: actor.workspaceId } });
  }

  private async insert(actor: CurrentMembership, name: string, description: string | null, graph: WorkflowGraph) {
    const count = await this.prisma.workflow.count({ where: { workspaceId: actor.workspaceId } });
    if (count >= MAX_WORKFLOWS)
      throw new ConflictException('This workspace already has 200 workflows. Delete one first');
    const row = await this.prisma.workflow.create({
      data: {
        workspaceId: actor.workspaceId,
        createdById: actor.userId,
        name,
        description,
        trigger: triggerOf(graph),
        draftGraph: toJson(graph),
      },
      select: workflowSelect,
    });
    return this.toSummary(actor, row);
  }

  private async find(workspaceId: string, id: string) {
    const row = await this.prisma.workflow.findFirst({ where: { id, workspaceId }, select: workflowSelect });
    if (!row) throw new NotFoundException('Workflow not found');
    return row;
  }

  private async findManageable(actor: CurrentMembership, id: string) {
    const row = await this.find(actor.workspaceId, id);
    if (!canManageWorkflow(actor, row)) {
      throw new ForbiddenException('Members can only change workflows they created');
    }
    return row;
  }

  /** Daftar cukup membawa jenis langkah, bukan seluruh graf. */
  private toSummary(
    actor: CurrentMembership,
    { draftGraph, createdById, webhookVersion: _version, ...row }: WorkflowRow,
  ) {
    return {
      ...row,
      steps: stepTypes(toGraph(draftGraph)),
      canManage: canManageWorkflow(actor, { createdById }),
    };
  }
}
