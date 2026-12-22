import { t, type TextKey } from '@/lib/i18n';
import {
  Bell,
  Braces,
  Clock,
  FileText,
  GitBranch,
  Globe,
  MessageSquare,
  MousePointerClick,
  Send,
  Sparkles,
  Webhook,
  type LucideIcon,
} from 'lucide-react';
import type { NodeType, TriggerType, WorkflowStatus } from '@/lib/types';

export type StepKind = 'trigger' | 'ai' | 'logic' | 'action';

/** Warna per jenis langkah, sama di daftar, template, dan kanvas. */
export const KIND_CLASS: Record<StepKind, string> = {
  trigger: 'bg-trigger-soft text-trigger',
  ai: 'bg-primary-soft text-primary-strong',
  logic: 'bg-logic-soft text-logic',
  action: 'bg-action-soft text-action',
};

export const KIND_LABEL: Record<StepKind, TextKey> = {
  trigger: 'Trigger',
  ai: 'AI step',
  logic: 'Condition',
  action: 'Action',
};

export const STEP_META: Record<NodeType, { label: TextKey; icon: LucideIcon; kind: StepKind }> = {
  'trigger.manual': { label: 'Manual start', icon: MousePointerClick, kind: 'trigger' },
  'trigger.webhook': { label: 'Webhook', icon: Webhook, kind: 'trigger' },
  'trigger.schedule': { label: 'Schedule', icon: Clock, kind: 'trigger' },
  'ai.classify': { label: 'AI classify', icon: Sparkles, kind: 'ai' },
  'ai.extract': { label: 'AI extract', icon: Braces, kind: 'ai' },
  'ai.summarize': { label: 'AI summarize', icon: FileText, kind: 'ai' },
  'logic.condition': { label: 'Condition', icon: GitBranch, kind: 'logic' },
  'action.http': { label: 'HTTP request', icon: Globe, kind: 'action' },
  'action.discord': { label: 'Discord message', icon: MessageSquare, kind: 'action' },
  'action.telegram': { label: 'Telegram message', icon: Send, kind: 'action' },
  'action.notify': { label: 'In-app notification', icon: Bell, kind: 'action' },
};

/** Nama langkah bawaan template. Pasangannya di backend: src/workflows/templates.ts. */
const TEMPLATE_STEPS: TextKey[] = [
  'Start manually',
  'Form submitted',
  'Read and classify',
  'Is it urgent?',
  'Alert the team',
  'Add to inbox',
  'Every day at 08:00',
  'Get the latest news',
  'Summarize',
  'Post to Discord',
  'Email received',
  'Extract details',
  'Create the record',
  'Paste notes',
];
const DEFAULT_NAMES = new Set<string>([...TEMPLATE_STEPS, ...Object.values(STEP_META).map((m) => m.label)]);

/** Nama bawaan mengikuti bahasa tampilan; nama yang diketik pengguna tampil apa adanya. */
export const stepName = (name: string) => (DEFAULT_NAMES.has(name) ? t(name as TextKey) : name);

export const TRIGGER_LABEL: Record<TriggerType, TextKey> = {
  MANUAL: 'Manual',
  WEBHOOK: 'Webhook',
  SCHEDULE: 'Schedule',
};

export const STATUS_META: Record<WorkflowStatus, { label: TextKey; className: string }> = {
  DRAFT: { label: 'Draft', className: 'bg-logic-soft text-logic' },
  ACTIVE: { label: 'Active', className: 'bg-action-soft text-action' },
  PAUSED: { label: 'Paused', className: 'bg-trigger-soft text-trigger' },
};

/** Ukuran kotak langkah di kanvas. */
export const NODE_SIZE = { width: 232, height: 76 };
