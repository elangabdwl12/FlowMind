import { Module } from '@nestjs/common';
import { ConnectionsModule } from '../connections/connections.module.js';
import { AiExecutors } from './ai-executors.js';

@Module({ imports: [ConnectionsModule], providers: [AiExecutors], exports: [AiExecutors] })
export class AiModule {}
