import Anthropic from '@anthropic-ai/sdk';
import { ApiError, FinishReason, GoogleGenAI, ThinkingLevel } from '@google/genai';
import { Injectable, Logger } from '@nestjs/common';
import { StepError } from '../runs/engine/step.js';
import { AI_MODELS, type AiProvider } from './models.js';

/** Disimpan terenkripsi di koneksi. */
export interface AiSecret {
  key: string;
  model: string;
}

export interface AiRequest {
  /** Aturan dari FlowMind dan pembuat workflow. */
  system: string;
  /** Teks dari luar. Dikirim terpisah dari aturan, agar isinya tidak diperlakukan sebagai perintah. */
  text: string;
  /** JSON Schema objek yang harus dijawab. */
  schema: Record<string, unknown>;
}

export interface AiReply {
  json: string;
  tokens: number;
}

type Ask = (secret: AiSecret, request: AiRequest) => Promise<AiReply>;

/** Sedikit di bawah batas waktu satu langkah, agar pengguna mendapat alasan yang jelas. */
const TIMEOUT_MS = 18_000;
/** Termasuk token berpikir model. Jawabannya sendiri pendek. */
const MAX_TOKENS = 4000;

/** Setiap penyedia hanya perlu menjawab satu hal: teks masuk, JSON sesuai skema keluar. */
const PROVIDERS: Record<AiProvider, Ask> = {
  async GEMINI({ key, model }, { system, text, schema }) {
    const client = new GoogleGenAI({ apiKey: key, vertexai: false, httpOptions: { timeout: TIMEOUT_MS } });
    const reply = await client.models.generateContent({
      model,
      contents: text,
      config: {
        systemInstruction: system,
        responseMimeType: 'application/json',
        responseJsonSchema: schema,
        maxOutputTokens: MAX_TOKENS,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const reason = reply.candidates?.[0]?.finishReason;
    if (reason === FinishReason.MAX_TOKENS) throw new StepError(TOO_LONG);
    if (reason !== FinishReason.STOP) throw new StepError(DECLINED);
    return { json: reply.text ?? '', tokens: reply.usageMetadata?.totalTokenCount ?? 0 };
  },

  async CLAUDE({ key, model }, { system, text, schema }) {
    // Mesin workflow sudah punya percobaan ulang sendiri, jadi milik SDK dimatikan.
    const client = new Anthropic({ apiKey: key, authToken: null, timeout: TIMEOUT_MS, maxRetries: 0 });
    const reply = await client.beta.messages.create({
      model,
      max_tokens: MAX_TOKENS,
      system,
      messages: [{ role: 'user', content: text }],
      output_config: { effort: 'low', format: { type: 'json_schema', schema } },
      // Jika model menolak karena filter keamanan, model lain mencobanya di permintaan yang sama.
      ...(AI_MODELS[model]?.fallback && { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }),
    });
    if (reply.stop_reason === 'max_tokens') throw new StepError(TOO_LONG);
    if (reply.stop_reason === 'refusal') throw new StepError(DECLINED);
    if (reply.stop_reason !== 'end_turn') throw new StepError(UNREADABLE, true);
    const json = reply.content.map((block) => (block.type === 'text' ? block.text : '')).join('');
    return { json, tokens: reply.usage.input_tokens + reply.usage.output_tokens };
  },
};

const TOO_LONG = 'The AI answer was too long. Ask for less in the instructions';
const DECLINED = 'The AI declined to answer this message';
export const UNREADABLE = 'The AI gave an answer that could not be read';

@Injectable()
export class AiClient {
  private readonly logger = new Logger(AiClient.name);

  async ask(provider: AiProvider, secret: AiSecret, request: AiRequest): Promise<AiReply> {
    try {
      return await PROVIDERS[provider](secret, request);
    } catch (e) {
      if (e instanceof StepError) throw e;
      const status =
        e instanceof ApiError || e instanceof Anthropic.APIError ? (e.status as number | undefined) : undefined;
      // Hanya kode statusnya: pesan asli penyedia bisa memuat potongan kunci atau isi pesan pelanggan.
      this.logger.warn(`${provider} gagal dengan status ${status ?? 'tanpa jawaban'}`);
      throw aiError(status, e);
    }
  }
}

function aiError(status: number | undefined, e: unknown) {
  // Gemini menjawab 400, bukan 401, untuk kunci yang salah.
  const badKey = status === 400 && e instanceof ApiError && /API_KEY_INVALID|API key/i.test(e.message);
  if (status === 401 || status === 403 || badKey) return new StepError('The AI service does not accept this API key');
  if (status === 404) return new StepError('This AI model is not available for this key. Create the connection again');
  if (status === 429) return new StepError('The AI limit for this key is reached. Try again later', true);
  if (status === undefined || status === 408 || status >= 500) {
    return new StepError('The AI service did not answer', true);
  }
  return new StepError('The AI service could not process this request');
}
