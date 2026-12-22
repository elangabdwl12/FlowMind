import { timingSafeEqual } from 'node:crypto';
import { Controller, ForbiddenException, Get, Headers, Logger } from '@nestjs/common';
import { Public } from '../common/decorators/public.decorator.js';
import { isDemoMode } from '../common/guards/demo-mode.guard.js';
import { resetDemo } from '../demo/reset-demo.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { Maintenance } from './maintenance.js';

/** Penjadwal luar (Vercel Cron) mengirim "Authorization: Bearer <CRON_SECRET>". Tanpa CRON_SECRET selalu ditolak. */
export function hasCronSecret(authorization = '', secret = process.env.CRON_SECRET) {
  if (!secret) return false;
  const [a, b] = [Buffer.from(authorization), Buffer.from(`Bearer ${secret}`)];
  return a.length === b.length && timingSafeEqual(a, b);
}

@Public()
@Controller('cron')
export class CronController {
  private readonly logger = new Logger(CronController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly maintenance: Maintenance,
  ) {}

  /** Boleh dipanggil lebih sering dari sekali sehari: jadwal dan eksekusi tidak pernah berjalan dua kali. */
  @Get('tick')
  async tick(@Headers('authorization') authorization?: string) {
    if (!hasCronSecret(authorization)) throw new ForbiddenException();
    await this.maintenance.tick();
    return { ok: true };
  }

  /** Hanya berjalan di mode demo, jadi data asli tidak pernah terhapus. */
  @Get('reset-demo')
  async reset(@Headers('authorization') authorization?: string) {
    if (!isDemoMode() || !hasCronSecret(authorization)) throw new ForbiddenException();
    await resetDemo(this.prisma);
    this.logger.log('Data demo dikembalikan ke awal');
    return { ok: true };
  }
}
