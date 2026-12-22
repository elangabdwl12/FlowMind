import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AiClient, type AiRequest, type AiSecret } from '../ai/ai-client.js';
import { AI_MODELS, type AiProvider } from '../ai/models.js';
import type { CurrentMembership } from '../common/decorators/current-user.decorator.js';
import { SecretBox } from '../common/crypto/secret-box.js';
import { HttpClient } from '../common/net/http-client.js';
import type { ConnectionType } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StepError } from '../runs/engine/step.js';
import type { NodeType, WorkflowGraph } from '../workflows/graph.js';
import { findTelegramChats, type MessengerSecrets, type MessengerType, sendMessage } from './messengers.js';
import { type CreateConnectionDto, DISCORD_URL } from './dto/connection.dto.js';

/** Jenis koneksi yang boleh dipilih di tiap langkah. */
const CONNECTION_FOR: Partial<Record<NodeType, ConnectionType[]>> = {
  'ai.classify': ['GEMINI', 'CLAUDE'],
  'ai.extract': ['GEMINI', 'CLAUDE'],
  'ai.summarize': ['GEMINI', 'CLAUDE'],
  'action.discord': ['DISCORD'],
  'action.telegram': ['TELEGRAM'],
  'action.http': ['HTTP'],
};

const PING: AiRequest = {
  system: 'Answer with ok.',
  text: 'Are you there?',
  schema: {
    type: 'object',
    properties: { answer: { type: 'string' } },
    required: ['answer'],
    additionalProperties: false,
  },
};

const GONE = 'The connection used by this step no longer exists';

const summarySelect = {
  id: true,
  type: true,
  name: true,
  hint: true,
  origin: true,
  createdAt: true,
  createdBy: { select: { id: true, name: true } },
} as const;

/** Semua anggota melihat nama koneksi agar bisa memakainya. Isi rahasianya tidak pernah keluar dari server. */
@Injectable()
export class ConnectionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly box: SecretBox,
    private readonly client: HttpClient,
    private readonly ai: AiClient,
  ) {}

  async list({ workspaceId }: CurrentMembership) {
    const [rows, usage] = await Promise.all([
      this.prisma.connection.findMany({
        where: { workspaceId },
        orderBy: { createdAt: 'desc' },
        select: summarySelect,
      }),
      this.usage(workspaceId),
    ]);
    return rows.map((row) => ({ ...row, usedBy: usage.get(row.id) ?? 0 }));
  }

  async create(actor: CurrentMembership, dto: CreateConnectionDto) {
    const { secret, hint, origin } = this.describe(dto);
    const row = await this.prisma.connection.create({
      data: {
        workspaceId: actor.workspaceId,
        createdById: actor.userId,
        type: dto.type,
        name: dto.name,
        secret: this.box.seal(JSON.stringify(secret), actor.workspaceId),
        hint,
        origin,
      },
      select: summarySelect,
    });
    return { ...row, usedBy: 0 };
  }

  async remove({ workspaceId }: CurrentMembership, id: string) {
    if ((await this.usage(workspaceId)).get(id)) {
      throw new ConflictException('A workflow still uses this connection. Change that workflow first');
    }
    const { count } = await this.prisma.connection.deleteMany({ where: { id, workspaceId } });
    if (count === 0) throw new NotFoundException('Connection not found');
  }

  /** Kirim satu pesan percobaan, atau ajukan satu pertanyaan kecil ke AI. */
  async test({ workspaceId }: CurrentMembership, id: string) {
    const row = await this.prisma.connection.findFirst({ where: { id, workspaceId }, select: { type: true } });
    if (!row) throw new NotFoundException('Connection not found');
    const { type } = row;
    if (type === 'HTTP') throw new BadRequestException('API keys cannot be tested here');
    if (type === 'GEMINI' || type === 'CLAUDE') {
      const { provider, secret } = await asBadRequest(() => this.openAi(workspaceId, id));
      await asBadRequest(() => this.ai.ask(provider, secret, PING));
      return;
    }
    await asBadRequest(() => this.send(workspaceId, id, type, 'FlowMind is connected to this chat.'));
  }

  telegramChats(token: string) {
    return asBadRequest(() => findTelegramChats(this.client, token));
  }

  async send<T extends MessengerType>(workspaceId: string, id: string, type: T, text: string) {
    const { secret } = await this.open<MessengerSecrets[T]>(workspaceId, id, type);
    await sendMessage(this.client, type, secret, text);
  }

  /** Apakah semua koneksi yang dipakai graf ada di workspace ini, dengan jenis yang sesuai? */
  async allExist(workspaceId: string, { nodes }: WorkflowGraph) {
    const used = nodes.filter((n) => n.config.connection);
    const rows = await this.prisma.connection.findMany({
      where: { workspaceId, id: { in: used.map((n) => n.config.connection) } },
      select: { id: true, type: true },
    });
    return used.every((n) =>
      rows.some((r) => r.id === n.config.connection && CONNECTION_FOR[n.type]?.includes(r.type)),
    );
  }

  async openAi(workspaceId: string, id: string) {
    const { secret, type } = await this.open<AiSecret>(workspaceId, id, 'GEMINI', 'CLAUDE');
    return { provider: type as AiProvider, secret };
  }

  async openHttp(workspaceId: string, id: string) {
    const { secret, origin } = await this.open<{ header: string; value: string }>(workspaceId, id, 'HTTP');
    return { ...secret, origin };
  }

  private async open<T>(workspaceId: string, id: string, ...types: ConnectionType[]) {
    const row = await this.prisma.connection.findFirst({
      where: { id, workspaceId, type: { in: types } },
      select: { type: true, secret: true, origin: true },
    });
    if (!row) throw new StepError(GONE);
    try {
      return { secret: JSON.parse(this.box.open(row.secret, workspaceId)) as T, origin: row.origin, type: row.type };
    } catch {
      // Kunci enkripsi server sudah berganti.
      throw new StepError('This connection can no longer be opened. Create it again');
    }
  }

  private describe(dto: CreateConnectionDto) {
    if (dto.type === 'DISCORD') {
      const [, id, token] = DISCORD_URL.exec(dto.webhookUrl!)!;
      const url = `https://discord.com/api/webhooks/${id}/${token}`;
      return { secret: { url }, hint: `discord.com …${id.slice(-4)}`, origin: null };
    }
    if (dto.type === 'TELEGRAM') {
      const chatId = dto.chatId!;
      return { secret: { token: dto.botToken!, chatId }, hint: `Telegram …${chatId.slice(-4)}`, origin: null };
    }
    if (dto.type === 'GEMINI' || dto.type === 'CLAUDE') {
      const key = dto.apiKey!;
      const model = dto.model!;
      if (AI_MODELS[model]?.provider !== dto.type) throw new BadRequestException('Choose a model from the list');
      return { secret: { key, model } satisfies AiSecret, hint: `${model} …${key.slice(-4)}`, origin: null };
    }
    if (!URL.canParse(dto.address!)) throw new BadRequestException('Enter an address that starts with https://');
    const { origin, protocol } = new URL(dto.address!);
    // Kunci lewat http biasa bisa dibaca siapa pun di jaringan. Test memakai server tiruan di localhost.
    if (protocol !== 'https:' && process.env.ALLOW_PRIVATE_HTTP !== 'true') {
      throw new BadRequestException('Enter an address that starts with https://');
    }
    return { secret: { header: dto.header!, value: dto.key! }, hint: `${dto.header} …${dto.key!.slice(-2)}`, origin };
  }

  /** Berapa workflow (draf atau yang terbit) yang memakai tiap koneksi. */
  private async usage(workspaceId: string) {
    const workflows = await this.prisma.workflow.findMany({
      where: { workspaceId },
      select: { draftGraph: true, publishedGraph: true },
    });
    const count = new Map<string, number>();
    for (const { draftGraph, publishedGraph } of workflows) {
      const graphs = [draftGraph, publishedGraph].filter((g) => g !== null) as unknown as WorkflowGraph[];
      const ids = new Set(graphs.flatMap((g) => g.nodes.flatMap((n) => n.config.connection || [])));
      for (const id of ids) count.set(id, (count.get(id) ?? 0) + 1);
    }
    return count;
  }
}

/** Kegagalan layanan luar saat pengguna menunggu jawaban, bukan saat workflow berjalan. */
async function asBadRequest<T>(work: () => Promise<T>) {
  try {
    return await work();
  } catch (e) {
    if (e instanceof StepError) throw new BadRequestException(e.message);
    throw e;
  }
}
