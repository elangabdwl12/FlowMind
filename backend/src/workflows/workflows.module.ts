import { Module } from '@nestjs/common';
import { ConnectionsModule } from '../connections/connections.module.js';
import { TemplatesController, WorkflowsController } from './workflows.controller.js';
import { WorkflowsService } from './workflows.service.js';

@Module({
  imports: [ConnectionsModule],
  controllers: [WorkflowsController, TemplatesController],
  providers: [WorkflowsService],
})
export class WorkflowsModule {}
