import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { type CurrentMembership, Membership } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { DemoLocked } from '../common/guards/demo-mode.guard.js';
import { RateLimit } from '../common/guards/rate-limit.guard.js';
import { ConnectionsService } from './connections.service.js';
import { CreateConnectionDto, TelegramChatsDto } from './dto/connection.dto.js';

/** Semua anggota boleh memakai koneksi; hanya Owner dan Admin yang boleh menambah, menguji, dan menghapus. */
@Controller('workspaces/:workspaceId/connections')
export class ConnectionsController {
  constructor(private readonly connections: ConnectionsService) {}

  @Get()
  list(@Membership() membership: CurrentMembership) {
    return this.connections.list(membership);
  }

  @Post()
  @Roles('OWNER', 'ADMIN')
  @DemoLocked()
  create(@Membership() membership: CurrentMembership, @Body() dto: CreateConnectionDto) {
    return this.connections.create(membership, dto);
  }

  @Post('telegram-chats')
  @HttpCode(200)
  @Roles('OWNER', 'ADMIN')
  @DemoLocked()
  @RateLimit({ limit: 20, ttl: 60_000 })
  telegramChats(@Body() dto: TelegramChatsDto) {
    return this.connections.telegramChats(dto.botToken);
  }

  @Post(':id/test')
  @HttpCode(204)
  @Roles('OWNER', 'ADMIN')
  @DemoLocked()
  @RateLimit({ limit: 10, ttl: 60_000 })
  async test(@Membership() membership: CurrentMembership, @Param('id') id: string) {
    await this.connections.test(membership, id);
  }

  @Delete(':id')
  @HttpCode(204)
  @Roles('OWNER', 'ADMIN')
  @DemoLocked()
  async remove(@Membership() membership: CurrentMembership, @Param('id') id: string) {
    await this.connections.remove(membership, id);
  }
}
