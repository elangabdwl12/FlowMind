import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import { type CurrentMembership, Membership } from '../common/decorators/current-user.decorator.js';
import { CreateWorkflowDto, PublishDto, SaveGraphDto, UpdateWorkflowDto } from './dto/workflow.dto.js';
import { stepTypes, triggerOf } from './graph.js';
import { TEMPLATES } from './templates.js';
import { WorkflowsService } from './workflows.service.js';

/** Keanggotaan sudah dicek WorkspaceGuard; hak ubah per workflow dicek di service. */
@Controller('workspaces/:workspaceId/workflows')
export class WorkflowsController {
  constructor(private readonly workflows: WorkflowsService) {}

  @Get()
  list(@Membership() membership: CurrentMembership) {
    return this.workflows.list(membership);
  }

  @Post()
  create(@Membership() membership: CurrentMembership, @Body() dto: CreateWorkflowDto) {
    return this.workflows.create(membership, dto);
  }

  @Get(':id')
  get(@Membership() membership: CurrentMembership, @Param('id') id: string) {
    return this.workflows.get(membership, id);
  }

  @Patch(':id')
  update(@Membership() membership: CurrentMembership, @Param('id') id: string, @Body() dto: UpdateWorkflowDto) {
    return this.workflows.update(membership, id, dto);
  }

  @Put(':id/graph')
  saveGraph(@Membership() membership: CurrentMembership, @Param('id') id: string, @Body() dto: SaveGraphDto) {
    return this.workflows.saveGraph(membership, id, dto);
  }

  @Post(':id/publish')
  @HttpCode(200)
  publish(@Membership() membership: CurrentMembership, @Param('id') id: string, @Body() dto: PublishDto) {
    return this.workflows.publish(membership, id, dto);
  }

  @Post(':id/pause')
  @HttpCode(200)
  pause(@Membership() membership: CurrentMembership, @Param('id') id: string) {
    return this.workflows.pause(membership, id);
  }

  @Post(':id/resume')
  @HttpCode(200)
  resume(@Membership() membership: CurrentMembership, @Param('id') id: string) {
    return this.workflows.resume(membership, id);
  }

  @Post(':id/webhook-address')
  @HttpCode(200)
  replaceWebhookAddress(@Membership() membership: CurrentMembership, @Param('id') id: string) {
    return this.workflows.replaceWebhookAddress(membership, id);
  }

  @Post(':id/duplicate')
  duplicate(@Membership() membership: CurrentMembership, @Param('id') id: string) {
    return this.workflows.duplicate(membership, id);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Membership() membership: CurrentMembership, @Param('id') id: string) {
    await this.workflows.remove(membership, id);
  }
}

/** Daftar template sama untuk semua workspace, cukup login. */
@Controller('workflow-templates')
export class TemplatesController {
  @Get()
  list() {
    return TEMPLATES.map(({ graph, ...t }) => ({ ...t, trigger: triggerOf(graph), steps: stepTypes(graph) }));
  }
}
