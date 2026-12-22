import { Transform } from 'class-transformer';
import { IsIn, IsString, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { AI_MODELS } from '../../ai/models.js';
import { ConnectionType } from '../../generated/prisma/enums.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const isTelegram = (dto: CreateConnectionDto) => dto.type === 'TELEGRAM';
const isAi = (dto: CreateConnectionDto) => dto.type === 'GEMINI' || dto.type === 'CLAUDE';
const isHttp = (dto: CreateConnectionDto) => dto.type === 'HTTP';

/** Alamat resmi webhook Discord. Host lain ditolak agar rahasianya tidak bisa diarahkan ke tempat lain. */
export const DISCORD_URL =
  /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/(\d{5,30})\/([\w-]{20,200})$/;

const BOT_TOKEN = /^\d{5,20}:[\w-]{20,100}$/;

export class CreateConnectionDto {
  @IsIn(Object.values(ConnectionType), { message: 'Unknown connection type' })
  type!: ConnectionType;

  @Transform(trim)
  @IsString({ message: 'Name is required' })
  @MinLength(2, { message: 'Name must be at least 2 characters' })
  @MaxLength(60, { message: 'Name must be at most 60 characters' })
  name!: string;

  @ValidateIf((dto: CreateConnectionDto) => dto.type === 'DISCORD')
  @Transform(trim)
  @Matches(DISCORD_URL, { message: 'Paste the full Discord webhook URL' })
  webhookUrl?: string;

  @ValidateIf(isTelegram)
  @Transform(trim)
  @Matches(BOT_TOKEN, { message: 'Paste the full bot token from BotFather' })
  botToken?: string;

  @ValidateIf(isTelegram)
  @Transform(trim)
  @Matches(/^(-?\d{1,20}|@[a-z]\w{3,31})$/i, { message: 'Enter a chat ID such as 123456789 or @channelname' })
  chatId?: string;

  @ValidateIf(isAi)
  @Transform(trim)
  @Matches(/^[\w.-]{20,300}$/, { message: 'Paste the full API key' })
  apiKey?: string;

  @ValidateIf(isAi)
  @IsIn(Object.keys(AI_MODELS), { message: 'Choose a model from the list' })
  model?: string;

  @ValidateIf(isHttp)
  @Transform(trim)
  @Matches(/^https?:\/\/[^\s/@]+/i, { message: 'Enter an address that starts with https://' })
  @MaxLength(300, { message: 'Enter an address that starts with https://' })
  address?: string;

  @ValidateIf(isHttp)
  @Transform(trim)
  // Header yang mengatur koneksi itu sendiri tidak boleh ditimpa.
  @Matches(/^(?!(?:host|connection|content-length|transfer-encoding|content-type|upgrade)$)[a-z][a-z0-9-]{0,59}$/i, {
    message: 'Enter a header name such as Authorization or X-API-Key',
  })
  header?: string;

  @ValidateIf(isHttp)
  @Transform(trim)
  @Matches(/^[\x20-\x7e]{4,2000}$/, { message: 'Enter the key or token' })
  key?: string;
}

export class TelegramChatsDto {
  @Transform(trim)
  @Matches(BOT_TOKEN, { message: 'Paste the full bot token from BotFather' })
  botToken!: string;
}
