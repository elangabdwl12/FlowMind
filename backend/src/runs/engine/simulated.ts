import { StepError, type StepContext, type StepData, type StepExecutor } from './step.js';

/**
 * Pengganti untuk langkah yang belum terhubung ke layanan asli: AI dan pengirim pesan tanpa koneksi, serta HTTP
 * tanpa alamat. Dengan begitu workflow bisa dicoba sebelum layanannya disiapkan. Hasilnya dihitung dengan aturan kata sederhana,
 * jadi selalu sama untuk masukan yang sama, dan tidak ada data yang keluar dari server.
 */
const LATENCY_MS = process.env.NODE_ENV === 'test' ? 0 : 700;

const simulated = (output: (ctx: StepContext) => StepData): StepExecutor => ({
  simulated: true,
  async execute(ctx) {
    await new Promise((resolve) => setTimeout(resolve, LATENCY_MS));
    const { testFailure } = ctx.run;
    if (testFailure === 'ALWAYS' || (testFailure === 'ONCE' && ctx.attempt === 1)) {
      throw new StepError('The service did not answer (test failure)', true);
    }
    return { output: output(ctx) };
  },
});

/** Kata kunci Inggris dan Indonesia. */
const URGENT = /\b(urgent|asap|immediately|not arrived|broken|angry|mendesak|segera|darurat|belum sampai|rusak)\b/i;
const CATEGORIES: [string, RegExp][] = [
  ['complaint', /\b(not arrived|broken|refund|angry|complain|late\b|belum sampai|rusak|terlambat|kecewa)/i],
  ['sales', /\b(price|quote|buy|order|harga|penawaran|beli|pesan)/i],
];

const sentences = (s: string) =>
  s
    .match(/[^.!?\n]+[.!?]*/g)
    ?.map((x) => x.trim())
    .filter(Boolean) ?? [];
const messageOf = (data: StepData) => String(data.message ?? '');

export const classify = simulated(({ data }) => {
  const message = messageOf(data);
  return {
    summary: (sentences(message)[0] ?? 'Empty message').slice(0, 200),
    category: CATEGORIES.find(([, words]) => words.test(message))?.[0] ?? 'question',
    urgency: URGENT.test(message) ? 'high' : 'low',
  };
});

const EXTRACTORS: Record<string, RegExp> = {
  company: /\b(?:from|at|dari)\s+((?:[A-Z][\w&]*\s?){1,4})/,
  phone: /(\+?\d[\d\s-]{7,}\d)/,
  orderNumber: /(?:#|order\s+(?:no\.?\s*)?|pesanan\s+)([A-Z]*-?\d{3,})/i,
};

export const extract = simulated(({ node, data }) => {
  const message = messageOf(data);
  const fields = (node.config.output ?? '').split(',').map((f) => f.trim());
  return Object.fromEntries(
    fields
      .filter(Boolean)
      .map((f) => [f, (Object.hasOwn(EXTRACTORS, f) ? EXTRACTORS[f].exec(message)?.[1].trim() : '') || 'not found']),
  );
});

export const summarize = simulated(({ data }) => ({
  summary: sentences(messageOf(data)).slice(0, 3).join(' ') || 'Empty message',
}));

export const http = simulated(({ node }): StepData =>
  node.config.method === 'GET'
    ? {
        status: 200,
        message: 'Orders are up 12% this week. Two suppliers changed their prices. A new store opens Friday.',
      }
    : { status: 201 },
);

export const message = simulated((): StepData => ({ sent: true }));
