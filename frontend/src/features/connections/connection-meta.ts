import { KeyRound, MessageSquare, Send, Sparkles, type LucideIcon } from 'lucide-react';
import type { TextKey } from '@/lib/i18n';
import type { ConnectionType } from '@/lib/types';

export const CONNECTION_META: Record<
  ConnectionType,
  { label: TextKey; help: TextKey; icon: LucideIcon; tone: string }
> = {
  DISCORD: {
    label: 'Discord channel',
    help: 'Posts messages to one channel.',
    icon: MessageSquare,
    tone: 'bg-primary-soft text-primary-strong',
  },
  TELEGRAM: {
    label: 'Telegram chat',
    help: 'Sends messages to your phone or a group.',
    icon: Send,
    tone: 'bg-logic-soft text-logic',
  },
  GEMINI: {
    label: 'Gemini AI',
    help: 'Google AI for AI steps. Has a free tier.',
    icon: Sparkles,
    tone: 'bg-primary-soft text-primary-strong',
  },
  CLAUDE: {
    label: 'Claude AI',
    help: 'Anthropic AI for AI steps. Paid by usage.',
    icon: Sparkles,
    tone: 'bg-trigger-soft text-trigger',
  },
  HTTP: {
    label: 'API key',
    help: 'Signs in to another app in HTTP steps.',
    icon: KeyRound,
    tone: 'bg-action-soft text-action',
  },
};

export const isAi = (type: ConnectionType) => type === 'GEMINI' || type === 'CLAUDE';

/** Pasangannya di backend: src/ai/models.ts. Yang pertama menjadi pilihan awal. */
export const AI_MODELS: Partial<Record<ConnectionType, { id: string; name: string; note: TextKey }[]>> = {
  GEMINI: [
    { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite', note: 'fastest and cheapest' },
    { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash', note: 'more capable' },
  ],
  CLAUDE: [
    { id: 'claude-opus-5-6', name: 'Claude Opus 5.6', note: 'most capable' },
    { id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5.6', note: 'balanced' },
    { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', note: 'fastest and cheapest' },
  ],
};
