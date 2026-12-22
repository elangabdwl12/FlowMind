import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  HttpCode,
  HttpException,
  NotFoundException,
  Param,
  PayloadTooLargeException,
  Post,
} from '@nestjs/common';
import { SecretBox } from '../common/crypto/secret-box.js';
import { Public } from '../common/decorators/public.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RunsService } from '../runs/runs.service.js';
import { triggerOf, type WorkflowGraph } from '../workflows/graph.js';
import { sameToken, webhookToken } from '../workflows/webhook-token.js';
import { toStepData } from '../runs/step-data.js';

const MAX_BODY = 32 * 1024;
export const MAX_PER_MINUTE = 60;

/** Penerima webhook: periksa, catat, langsung jawab. Langkahnya dikerjakan antrean setelah jawaban terkirim. */
@Public()
@Controller('hooks')
export class WebhooksController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly runs: RunsService,
    private readonly box: SecretBox,
  ) {}

  @Post(':workflowId/:token')
  @HttpCode(202)
  async receive(@Param('workflowId') id: string, @Param('token') token: string, @Body() body: unknown) {
    const workflow = await this.prisma.workflow.findUnique({ where: { id } });
    // Jawaban sama untuk workflow yang tidak ada dan token yang salah, agar id tidak bisa ditebak.
    if (!workflow || !sameToken(`${id}/${token}`, webhookToken(this.box, workflow))) {
      throw new NotFoundException('Webhook not found');
    }
    const graph = workflow.publishedGraph as unknown as WorkflowGraph | null;
    if (workflow.status !== 'ACTIVE' || !graph || triggerOf(graph) !== 'WEBHOOK') {
      throw new ConflictException('This workflow is not active');
    }

    const input = toStepData(body);
    if (!input) throw new BadRequestException('Send a JSON object or a form');
    if (Buffer.byteLength(JSON.stringify(body)) > MAX_BODY) throw new PayloadTooLargeException('Send at most 32 KB');

    // Dihitung di database, jadi batasnya tetap berlaku walau server berjalan lebih dari satu.
    const recent = await this.prisma.run.count({
      where: { workflowId: id, source: 'WEBHOOK', createdAt: { gt: new Date(Date.now() - 60_000) } },
    });
    if (recent >= MAX_PER_MINUTE) throw new HttpException('Too many requests. Try again in 1 minute', 429);

    const run = await this.runs.startPublished(workflow, 'WEBHOOK', input);
    await this.runs.enqueue(run.id);
    return { accepted: true, runId: run.id };
  }
}
