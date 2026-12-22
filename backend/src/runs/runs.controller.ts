import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { type CurrentMembership, Membership } from '../common/decorators/current-user.decorator.js';
import { RateLimit } from '../common/guards/rate-limit.guard.js';
import { ListRunsDto, RunStatsDto, StartRunDto } from './dto/run.dto.js';
import { RunStatsService } from './run-stats.service.js';
import { RunsService } from './runs.service.js';

@Controller('workspaces/:workspaceId/workflows/:workflowId/runs')
export class WorkflowRunsController {
  constructor(private readonly runs: RunsService) {}

  @Post()
  @RateLimit({ limit: 30, ttl: 60_000 })
  start(
    @Membership() membership: CurrentMembership,
    @Param('workflowId') workflowId: string,
    @Body() dto: StartRunDto,
  ) {
    return this.runs.start(membership, workflowId, dto);
  }
}

@Controller('workspaces/:workspaceId/runs')
export class RunsController {
  constructor(
    private readonly runs: RunsService,
    private readonly stats: RunStatsService,
  ) {}

  @Get()
  list(@Membership() membership: CurrentMembership, @Query() query: ListRunsDto) {
    return this.runs.list(membership, query);
  }

  // Harus di atas ':id', kalau tidak "stats" dianggap id eksekusi.
  @Get('stats')
  getStats(@Membership() membership: CurrentMembership, @Query() query: RunStatsDto) {
    return this.stats.get(membership, query.timeZone);
  }

  @Get(':id')
  get(@Membership() membership: CurrentMembership, @Param('id') id: string) {
    return this.runs.get(membership, id);
  }
}
