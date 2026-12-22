import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsTimeZone,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import type { NodeType, WorkflowEdge, WorkflowNode } from '../graph.js';
import { NODE_TYPES } from '../step-config.js';
import { TEMPLATE_KEYS } from '../templates.js';
import { NAME_MAX } from '../workflow-rules.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateWorkflowDto {
  @Transform(trim)
  @IsString({ message: 'Name is required' })
  @MinLength(2, { message: 'Name must be at least 2 characters' })
  @MaxLength(NAME_MAX, { message: `Name must be at most ${NAME_MAX} characters` })
  name!: string;

  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'Description must be text' })
  @MaxLength(300, { message: 'Description must be at most 300 characters' })
  description?: string;

  /** Kosong = mulai dari workflow kosong. */
  @IsOptional()
  @IsIn(TEMPLATE_KEYS, { message: 'Unknown template' })
  templateKey?: string;
}

export class UpdateWorkflowDto {
  // Bukan @IsOptional(): null harus ditolak karena kolom name wajib terisi.
  @Transform(trim)
  @IsString({ message: 'Name is required' })
  @MinLength(2, { message: 'Name must be at least 2 characters' })
  @MaxLength(NAME_MAX, { message: `Name must be at most ${NAME_MAX} characters` })
  name!: string;

  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'Description must be text' })
  @MaxLength(300, { message: 'Description must be at most 300 characters' })
  description?: string;
}

const ID = /^[\w-]{1,100}$/;
const BAD_GRAPH = { message: 'The steps could not be read' };

class PositionDto {
  @IsNumber({ allowNaN: false, allowInfinity: false }, BAD_GRAPH)
  @Min(-20_000, BAD_GRAPH)
  @Max(20_000, BAD_GRAPH)
  x!: number;

  @IsNumber({ allowNaN: false, allowInfinity: false }, BAD_GRAPH)
  @Min(-20_000, BAD_GRAPH)
  @Max(20_000, BAD_GRAPH)
  y!: number;
}

class NodeDto implements WorkflowNode {
  @Matches(ID, BAD_GRAPH)
  id!: string;

  @IsIn(NODE_TYPES, BAD_GRAPH)
  type!: NodeType;

  @Transform(trim)
  @IsString({ message: 'Every step needs a name' })
  @MinLength(1, { message: 'Every step needs a name' })
  @MaxLength(60, { message: 'Step names must be at most 60 characters' })
  name!: string;

  /** Isinya disaring per jenis langkah oleh withKnownConfig. */
  @IsObject(BAD_GRAPH)
  config!: Record<string, string>;

  @IsObject(BAD_GRAPH)
  @ValidateNested()
  @Type(() => PositionDto)
  position!: PositionDto;
}

class EdgeDto implements WorkflowEdge {
  @Matches(ID, BAD_GRAPH)
  id!: string;

  @Matches(ID, BAD_GRAPH)
  source!: string;

  @Matches(ID, BAD_GRAPH)
  target!: string;

  @IsOptional()
  @IsIn(['yes', 'no'], BAD_GRAPH)
  branch?: 'yes' | 'no';
}

export const MAX_STEPS = 40;

export class SaveGraphDto {
  @IsInt(BAD_GRAPH)
  revision!: number;

  @IsArray(BAD_GRAPH)
  @ArrayMaxSize(MAX_STEPS, { message: `A workflow can have at most ${MAX_STEPS} steps` })
  @ValidateNested({ each: true })
  @Type(() => NodeDto)
  nodes!: NodeDto[];

  @IsArray(BAD_GRAPH)
  @ArrayMaxSize(MAX_STEPS * 2, BAD_GRAPH)
  @ValidateNested({ each: true })
  @Type(() => EdgeDto)
  edges!: EdgeDto[];
}

export class PublishDto {
  @IsInt(BAD_GRAPH)
  revision!: number;

  /** Zona waktu perangkat pengirim; jadwal "08:00" berarti pukul 08:00 di sana. */
  @IsTimeZone({ message: 'Unknown time zone' })
  timeZone!: string;
}
