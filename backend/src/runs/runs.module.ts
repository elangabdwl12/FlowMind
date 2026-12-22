import { Module } from '@nestjs/common';
import { AiExecutors } from '../ai/ai-executors.js';
import { AiModule } from '../ai/ai.module.js';
import { isServerless } from '../config/env.js';
import { ActionExecutors } from '../connections/action-executors.js';
import { ConnectionsModule } from '../connections/connections.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { condition } from './engine/condition.js';
import { EXECUTORS, RunEngine, type Executors } from './engine/run-engine.js';
import { LocalRunQueue, RunQueue } from './engine/run-queue.js';
import { ServerlessRunQueue } from './engine/serverless-queue.js';
import { PrismaRunStore, RunStore } from './engine/run-store.js';
import { RunStatsService } from './run-stats.service.js';
import { RunsController, WorkflowRunsController } from './runs.controller.js';
import { RunsService } from './runs.service.js';

/** Pemicu tidak punya pekerjaan: hasilnya adalah data masukan eksekusi. */
const trigger = { execute: () => ({ output: {} }) };

/** Satu tempat yang menentukan siapa mengerjakan tiap jenis langkah. */
const executors = (notifications: NotificationsService, actions: ActionExecutors, ai: AiExecutors): Executors => ({
  'trigger.manual': trigger,
  'trigger.webhook': trigger,
  'trigger.schedule': trigger,
  'ai.classify': ai.classify,
  'ai.extract': ai.extract,
  'ai.summarize': ai.summarize,
  'logic.condition': condition,
  'action.http': actions.http,
  'action.discord': actions.discord,
  'action.telegram': actions.telegram,
  'action.notify': { execute: (ctx) => notifications.fromStep(ctx) },
});

@Module({
  imports: [NotificationsModule, ConnectionsModule, AiModule],
  controllers: [RunsController, WorkflowRunsController],
  providers: [
    RunsService,
    RunStatsService,
    RunEngine,
    { provide: RunStore, useClass: PrismaRunStore },
    {
      provide: RunQueue,
      useFactory: (store: RunStore) => (isServerless() ? new ServerlessRunQueue(store) : new LocalRunQueue(store)),
      inject: [RunStore],
    },
    { provide: EXECUTORS, useFactory: executors, inject: [NotificationsService, ActionExecutors, AiExecutors] },
  ],
  exports: [RunsService, RunQueue],
})
export class RunsModule {}
