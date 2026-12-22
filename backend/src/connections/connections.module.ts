import { Module } from '@nestjs/common';
import { AiClient } from '../ai/ai-client.js';
import { SecretBox } from '../common/crypto/secret-box.js';
import { HttpClient } from '../common/net/http-client.js';
import { ActionExecutors } from './action-executors.js';
import { ConnectionsController } from './connections.controller.js';
import { ConnectionsService } from './connections.service.js';

@Module({
  controllers: [ConnectionsController],
  providers: [ConnectionsService, ActionExecutors, AiClient, HttpClient, SecretBox],
  exports: [ConnectionsService, ActionExecutors, AiClient, SecretBox],
})
export class ConnectionsModule {}
