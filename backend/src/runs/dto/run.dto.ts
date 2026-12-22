import { Type } from 'class-transformer';
import { IsDate, IsIn, IsObject, IsOptional, IsString, IsTimeZone, MaxLength } from 'class-validator';
import { RunStatus, TestFailure, TriggerType } from '../../generated/prisma/enums.js';

export class StartRunDto {
  /** Data contoh untuk pemicu. */
  @IsOptional()
  @IsString({ message: 'Message must be text' })
  @MaxLength(5000, { message: 'Message must be at most 5000 characters' })
  message?: string;

  /** Kolom lain yang akan dikirim webhook. Disaring dengan aturan yang sama seperti kiriman sungguhan. */
  @IsOptional()
  @IsObject({ message: 'Send a JSON object or a form' })
  data?: Record<string, unknown>;

  @IsOptional()
  @IsIn(Object.values(TestFailure), { message: 'Unknown failure test' })
  testFailure?: TestFailure;
}

export class ListRunsDto {
  @IsOptional()
  @IsString()
  workflowId?: string;

  @IsOptional()
  @IsIn(['ACTIVE', RunStatus.SUCCEEDED, RunStatus.FAILED], { message: 'Unknown status' })
  status?: 'ACTIVE' | 'SUCCEEDED' | 'FAILED';

  @IsOptional()
  @IsIn(Object.values(TriggerType), { message: 'Unknown trigger' })
  source?: TriggerType;

  /** Hanya eksekusi sejak waktu ini. */
  @IsOptional()
  @Type(() => Date)
  @IsDate({ message: 'Invalid date' })
  since?: Date;

  /** createdAt eksekusi terakhir di halaman sebelumnya. */
  @IsOptional()
  @Type(() => Date)
  @IsDate({ message: 'Invalid page' })
  before?: Date;
}

export class RunStatsDto {
  /** Zona waktu perangkat pengguna, agar "hari ini" di grafik sama dengan hari ini baginya. */
  @IsTimeZone({ message: 'Unknown time zone' })
  timeZone!: string;
}
