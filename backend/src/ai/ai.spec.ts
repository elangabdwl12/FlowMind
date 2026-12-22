import { StepError, type StepContext } from '../runs/engine/step.js';
import type { NodeType } from '../workflows/graph.js';
import { AiClient, type AiRequest } from './ai-client.js';
import { AiExecutors } from './ai-executors.js';

const ctx = (type: NodeType, config: Record<string, string>, message = 'Pesanan A-1042 belum sampai'): StepContext => ({
  node: { id: 'a', type, name: 'a', config, position: { x: 0, y: 0 } },
  data: { message, email: 'sari@example.com' },
  attempt: 1,
  run: { id: 'r', workspaceId: 'w1', workflowName: 'W', testFailure: null },
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('Langkah AI', () => {
  const setup = (json = '{}', used = 0) => {
    const ask = vi.fn().mockResolvedValue({ json, tokens: 120 });
    const openAi = vi.fn().mockResolvedValue({ provider: 'GEMINI', secret: { key: 'k', model: 'm' } });
    const prisma = { runStep: { count: vi.fn().mockResolvedValue(used) } };
    return { ask, openAi, ai: new AiExecutors(prisma as never, { openAi } as never, { ask } as never) };
  };

  it('mengirim pesannya saja, terpisah dari aturan, dan mencatat token', async () => {
    const answer = { summary: 'Belum sampai', category: 'complaint', urgency: 'high' };
    const { ai, ask, openAi } = setup(JSON.stringify(answer));
    const result = await ai.classify.execute(ctx('ai.classify', { connection: 'c1', instructions: 'Be strict' }));
    expect(result).toEqual({ output: answer, aiTokens: 120 });
    expect(openAi).toHaveBeenCalledWith('w1', 'c1');
    const request = ask.mock.calls[0][2] as AiRequest;
    expect(request.text).toBe('Pesanan A-1042 belum sampai');
    expect(request.system).toContain('Be strict');
    expect(request.system).toMatch(/same language as the user message[^]*$/);
    expect(JSON.stringify(request)).not.toContain('sari@example.com');
  });

  it('extract meminta tepat kolom yang ditulis pengguna', async () => {
    const { ai, ask } = setup('{"company":"not found","orderNumber":"A-1042","extra":"x"}');
    const { output } = await ai.extract.execute(
      ctx('ai.extract', { connection: 'c1', output: 'company, orderNumber,' }),
    );
    expect(output).toEqual({ company: 'not found', orderNumber: 'A-1042' });
    expect((ask.mock.calls[0][2] as AiRequest).schema.required).toEqual(['company', 'orderNumber']);
  });

  it.each(['bukan json', 'null', '{"summary":5}'])('jawaban yang tidak sesuai dicoba lagi: %s', async (json) => {
    const { ai } = setup(json);
    await expect((async () => ai.summarize.execute(ctx('ai.summarize', { connection: 'c1' })))()).rejects.toMatchObject(
      { retryable: true },
    );
  });

  it('berhenti sebelum menghubungi AI saat jatah harian habis atau pesannya kosong', async () => {
    vi.stubEnv('AI_DAILY_LIMIT', '3');
    const { ai, ask } = setup('{}', 3);
    const run = (message?: string) =>
      (async () => ai.summarize.execute(ctx('ai.summarize', { connection: 'c1' }, message)))();
    await expect(run()).rejects.toThrow('last 24 hours');
    await expect(run('  ')).rejects.toThrow('no message');
    expect(ask).not.toHaveBeenCalled();
  });

  it('tanpa koneksi atau di demo online tetap simulasi', async () => {
    const { ai, ask } = setup();
    expect((await ai.classify.execute(ctx('ai.classify', {}))).output).toMatchObject({ urgency: 'high' });
    vi.stubEnv('DEMO_MODE', 'true');
    await ai.classify.execute(ctx('ai.classify', { connection: 'c1' }));
    expect(ask).not.toHaveBeenCalled();
  });
});

describe('AiClient', () => {
  const request = { system: 'Rules', text: 'Hi', schema: { type: 'object' } };
  const gemini = { key: 'kunci-rahasia', model: 'gemini-3.5-flash-lite' };
  const claude = { key: 'kunci-rahasia', model: 'claude-opus-5-6' };
  /** Jaringan tiruan: SDK aslinya tetap dipakai, jadi bentuk permintaannya ikut diperiksa. */
  const network = (status: number, body: unknown) => {
    const fetchMock = vi.fn((_url: string | URL, _init?: RequestInit) =>
      Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })),
    );
    vi.stubGlobal('fetch', fetchMock);
    return () => {
      const [url, init] = fetchMock.mock.calls[0];
      const text = init?.body as string;
      return { url: String(url), headers: new Headers(init?.headers), body: JSON.parse(text) as never };
    };
  };

  it('Gemini: skema, aturan, dan kunci di header', async () => {
    const sent = network(200, {
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{"a":"b"}' }] } }],
      usageMetadata: { totalTokenCount: 42 },
    });
    expect(await new AiClient().ask('GEMINI', gemini, request)).toEqual({ json: '{"a":"b"}', tokens: 42 });
    const { url, headers, body } = sent();
    expect(url).toBe('https://generativelanguage.googleapis.com/v1/models/gemini-3.5-flash-lite:generateContent');
    expect(headers.get('x-goog-api-key')).toBe('kunci-rahasia');
    expect(body).toMatchObject({
      systemInstruction: { parts: [{ text: 'Rules' }] },
      generationConfig: { responseMimeType: 'application/json', responseJsonSchema: { type: 'object' } },
    });
  });

  const claudeReply = (stop_reason: string) => ({
    content: [
      { type: 'thinking', thinking: '', signature: 's' },
      { type: 'text', text: '{"a":"b"}' },
    ],
    stop_reason,
    usage: { input_tokens: 30, output_tokens: 12 },
  });

  it('Claude: skema, dan model cadangan saat ditolak', async () => {
    const sent = network(200, claudeReply('end_turn'));
    expect(await new AiClient().ask('CLAUDE', claude, request)).toEqual({ json: '{"a":"b"}', tokens: 42 });
    const { url, headers, body } = sent();
    expect(url).toContain('https://api.anthropic.com/v1/messages');
    expect(headers.get('authorization')).toBe('Bearer kunci-rahasia');
    expect(body).toMatchObject({
      model: 'claude-opus-5-6',
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema' } },
    });
  });

  it('Claude: penolakan tidak dicoba ulang', async () => {
    network(200, claudeReply('refusal'));
    await expect(new AiClient().ask('CLAUDE', claude, request)).rejects.toMatchObject({ retryable: false });
  });

  const invalidKey = { error: { code: 400, status: 'INVALID_ARGUMENT', message: 'API key not valid: kunci-rahasia' } };
  it.each([
    ['GEMINI', 400, invalidKey, 'does not accept this API key', false],
    ['GEMINI', 429, {}, 'limit for this key', true],
    ['CLAUDE', 401, {}, 'does not accept this API key', false],
    ['CLAUDE', 404, {}, 'not available', false],
    ['CLAUDE', 529, {}, 'did not answer', true],
  ] as const)('%s %i menjadi pesan yang aman', async (provider, status, body, message, retryable) => {
    network(status, body);
    const error = await new AiClient()
      .ask(provider, provider === 'GEMINI' ? gemini : claude, request)
      .catch((e) => e as StepError);
    expect(error).toBeInstanceOf(StepError);
    expect((error as StepError).message).toContain(message);
    expect((error as StepError).message).not.toContain('kunci-rahasia');
    expect((error as StepError).retryable).toBe(retryable);
  });
});
