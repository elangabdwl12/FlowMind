export type AiProvider = 'GEMINI' | 'CLAUDE';

/** Model yang boleh dipilih. Pasangannya di frontend: features/connections/connection-meta.ts. */
export const AI_MODELS: Record<string, { provider: AiProvider; fallback?: boolean } | undefined> = {
  'gemini-3.5-flash-lite': { provider: 'GEMINI' },
  'gemini-3.8-flash': { provider: 'GEMINI' },
  'claude-opus-5-6': { provider: 'CLAUDE', fallback: true },
  'claude-sonnet-5-6': { provider: 'CLAUDE', fallback: true },
  'claude-haiku-5-5': { provider: 'CLAUDE' },
};
