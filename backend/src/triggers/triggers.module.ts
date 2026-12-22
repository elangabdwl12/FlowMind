import { Module } from '@nestjs/common';
import { ConnectionsModule } from '../connections/connections.module.js';
import { RunsModule } from '../runs/runs.module.js';
import { CronController } from './cron.controller.js';
import { Maintenance } from './maintenance.js';
import { Scheduler } from './scheduler.js';
import { WebhooksController } from './webhooks.controller.js';

/** Dua cara workflow berjalan sendiri: webhook dan jadwal. */
@Module({
  imports: [RunsModule, ConnectionsModule],
  controllers: [WebhooksController, CronController],
  providers: [Scheduler, Maintenance],
})
export class TriggersModule {}
