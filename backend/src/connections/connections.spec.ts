import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { AiClient } from '../ai/ai-client.js';
import { SecretBox } from '../common/crypto/secret-box.js';
import type { CurrentMembership } from '../common/decorators/current-user.decorator.js';
import type { HttpClient } from '../common/net/http-client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { StepContext } from '../runs/engine/step.js';
import type { NodeType } from '../workflows/graph.js';
import { ActionExecutors } from './action-executors.js';
import { ConnectionsService } from './connections.service.js';
import { CreateConnectionDto } from './dto/connection.dto.js';

const TOKEN = 'tokenRahasia-1234567890';
const WEBHOOK = `https://discord.com/api/webhooks/123456789012/${TOKEN}`;
const owner: CurrentMembership = { id: 'm', workspaceId: 'w1', userId: 'u1', role: 'OWNER' };

function setup(reply = { status: 200, body: 'ok' }) {
  const rows: Record<string, unknown>[] = [];
  const connection = {
    create: vi.fn(({ data }: { data: Record<string, unknown> }) => {
      rows.push({ id: `c${rows.length + 1}`, ...data });
      return Promise.resolve({ id: `c${rows.length}`, name: data.name, hint: data.hint });
    }),
    findFirst: vi.fn(({ where }: { where: Record<string, unknown> }) =>
      Promise.resolve(
        rows.find((r) =>
          Object.entries(where).every(([k, v]) =>
            k === 'type' ? (v as { in: unknown[] }).in.includes(r[k]) : r[k] === v,
          ),
        ) ?? null,
      ),
    ),
    deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
  };
  const workflow = { findMany: vi.fn().mockResolvedValue([]) };
  const client = { send: vi.fn().mockResolvedValue(reply) };
  const ai = { ask: vi.fn().mockResolvedValue({ json: '{}', tokens: 1 }) };
  const service = new ConnectionsService(
    { connection, workflow } as unknown as PrismaService,
    new SecretBox(),
    client as unknown as HttpClient,
    ai as unknown as AiClient,
  );
  return {
    rows,
    workflow,
    client,
    ai,
    connection,
    service,
    actions: new ActionExecutors(client as unknown as HttpClient, service),
  };
}

const ctx = (type: NodeType, config: Record<string, string>, data = {}, workspaceId = 'w1'): StepContext => ({
  node: { id: 'n1', type, name: 'n', config, position: { x: 0, y: 0 } },
  data,
  attempt: 1,
  run: { id: 'r1', workspaceId, workflowName: 'W', testFailure: null },
});

const api = {
  type: 'HTTP',
  name: 'Orders',
  address: 'https://api.example.com/v1',
  header: 'X-API-Key',
  key: 'kunci-rahasia',
} as const;

const telegram = { type: 'TELEGRAM', name: 'HP', botToken: `123456789:${TOKEN}`, chatId: '-100987654' } as const;

const gemini = { type: 'GEMINI', name: 'AI', apiKey: `AQ.${TOKEN}`, model: 'gemini-3.5-flash-lite' } as const;

describe('Koneksi', () => {
  it('menyimpan rahasia terenkripsi dan tidak pernah mengembalikannya', async () => {
    const { rows, client, service } = setup();
    const result = await service.create(owner, { type: 'DISCORD', name: 'Team', webhookUrl: WEBHOOK });
    expect(JSON.stringify([rows, result])).not.toContain(TOKEN);
    await service.send('w1', 'c1', 'DISCORD', 'Hi');
    expect(client.send.mock.calls[0][0]).toMatchObject({ url: WEBHOOK });
  });

  it('tidak bisa dibuka dari workspace lain', async () => {
    const { service } = setup();
    await service.create(owner, { type: 'DISCORD', name: 'Team', webhookUrl: WEBHOOK });
    await expect(service.send('w2', 'c1', 'DISCORD', 'Hi')).rejects.toThrow('no longer exists');
  });

  it('yang masih dipakai workflow tidak bisa dihapus', async () => {
    const { workflow, connection, service } = setup();
    workflow.findMany.mockResolvedValue([
      { draftGraph: { nodes: [] }, publishedGraph: { nodes: [{ config: { connection: 'c1' } }] } },
    ]);
    await expect(service.remove(owner, 'c1')).rejects.toThrow('still uses');
    expect(connection.deleteMany).not.toHaveBeenCalled();
  });

  it.each([
    [{ type: 'DISCORD', name: 'Team', webhookUrl: WEBHOOK }, true],
    [
      {
        type: 'DISCORD',
        name: 'Team',
        webhookUrl: 'https://discord.com.evil.test/api/webhooks/123456/abcdefghijklmnopqrstuv',
      },
      false,
    ],
    [{ type: 'DISCORD', name: 'Team' }, false],
    [telegram, true],
    [{ ...telegram, botToken: '123456:abc/../getMe' }, false],
    [{ ...telegram, chatId: 'Sari' }, false],
    [gemini, true],
    [{ ...gemini, apiKey: 'pendek' }, false],
    [{ ...gemini, model: 'toString' }, false],
    [api, true],
    [{ ...api, header: 'Host' }, false],
    [{ ...api, key: 'a\r\nX-Evil: 1' }, false],
  ])('validasi %j', async (body, valid) => {
    expect((await validate(plainToInstance(CreateConnectionDto, body))).length === 0).toBe(valid);
  });
});

describe('Aksi sungguhan', () => {
  it('Discord: mengisi template, memotong pesan, dan mematikan mention', async () => {
    const { client, service, actions } = setup({ status: 204, body: '' });
    await service.create(owner, { type: 'DISCORD', name: 'Team', webhookUrl: WEBHOOK });
    await actions.discord.execute(
      ctx('action.discord', { connection: 'c1', message: 'Baru: {{ summary }}{{none}}' }, { summary: '@everyone' }),
    );
    expect(client.send.mock.calls[0][0]).toMatchObject({
      url: WEBHOOK,
      json: { content: 'Baru: @everyone', allowed_mentions: { parse: [] } },
    });
  });

  it('AI: menguji dengan penyedia dan model yang dipilih, dan menolak model milik penyedia lain', async () => {
    const { ai, service, rows } = setup();
    await service.create(owner, gemini);
    expect(JSON.stringify(rows)).not.toContain(TOKEN);
    await service.test(owner, 'c1');
    expect(ai.ask.mock.calls[0].slice(0, 2)).toEqual(['GEMINI', { key: gemini.apiKey, model: gemini.model }]);
    await expect(service.create(owner, { ...gemini, model: 'claude-opus-5-6' })).rejects.toThrow('Choose a model');
  });

  it('Telegram: mengirim teks polos ke chat, dan menjelaskan bot yang belum dimulai', async () => {
    const { client, service, actions } = setup();
    await service.create(owner, telegram);
    const node = ctx('action.telegram', { connection: 'c1', message: '*{{summary}}*' }, { summary: '<b>' });
    await actions.telegram.execute(node);
    expect(client.send.mock.calls[0][0]).toMatchObject({
      url: `https://api.telegram.org/bot${telegram.botToken}/sendMessage`,
      json: { chat_id: '-100987654', text: '*<b>*' },
    });
    client.send.mockResolvedValue({ status: 403, body: '' });
    await expect(actions.telegram.execute(node)).rejects.toMatchObject({
      message: expect.stringContaining('press Start') as string,
      retryable: false,
    });
  });

  it('Telegram: menemukan chat yang menghubungi bot, tanpa pengulangan', async () => {
    const chat = { id: 42, first_name: 'Sari' };
    const result = [{ message: { chat } }, { message: { chat } }, { channel_post: { chat: { id: -7, title: 'Tim' } } }];
    const { service } = setup({ status: 200, body: JSON.stringify({ ok: true, result }) });
    expect(await service.telegramChats(telegram.botToken)).toEqual([
      { id: '42', name: 'Sari' },
      { id: '-7', name: 'Tim' },
    ]);
  });

  it('demo online tidak pernah mengirim pesan, walau koneksinya ada', async () => {
    vi.stubEnv('DEMO_MODE', 'true');
    const { client, service, actions } = setup();
    await service.create(owner, telegram);
    const step = ctx('action.telegram', { connection: 'c1', message: 'Hi' });
    expect((actions.telegram.simulated as (n: typeof step.node) => boolean)(step.node)).toBe(true);
    await actions.telegram.execute(step);
    expect(client.send).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });

  it('kunci API hanya dikirim ke alamat pemiliknya dan disamarkan di hasil', async () => {
    const { client, service, actions } = setup({ status: 200, body: 'echo kunci-rahasia' });
    await service.create(owner, api);
    const run = (url: string) =>
      actions.http.execute(ctx('action.http', { method: 'GET', url, connection: 'c1' }, { q: 'a&b' }));
    await expect(run('https://evil.test/?x=')).rejects.toThrow('its own address');
    expect(client.send).not.toHaveBeenCalled();

    expect((await run('https://api.example.com/find?q={{q}}')).output).toEqual({ status: 200, message: 'echo •••' });
    expect(client.send.mock.calls[0][0]).toMatchObject({
      url: 'https://api.example.com/find?q=a%26b',
      headers: { 'X-API-Key': 'kunci-rahasia' },
    });
  });

  it('status gagal menjadi error langkah', async () => {
    const { actions } = setup({ status: 503, body: '' });
    await expect(
      actions.http.execute(ctx('action.http', { method: 'POST', url: 'https://api.example.com' })),
    ).rejects.toMatchObject({ message: 'The server answered 503', retryable: true });
  });

  it('tanpa alamat atau koneksi ditandai simulasi dan tidak menghubungi siapa pun', async () => {
    const { client, actions } = setup();
    const { node } = ctx('action.http', { method: 'POST' });
    expect((actions.http.simulated as (n: typeof node) => boolean)(node)).toBe(true);
    await actions.http.execute(ctx('action.http', { method: 'POST' }));
    expect(client.send).not.toHaveBeenCalled();
  });
});
