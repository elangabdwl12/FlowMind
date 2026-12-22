import { Check, Clock, Loader2, RotateCw, X, type LucideIcon } from 'lucide-react';
import type { TextKey } from '@/lib/i18n';
import type { Run, RunStatus } from '@/lib/types';

export const isActive = ({ status }: Pick<Run, 'status'>) => status !== 'SUCCEEDED' && status !== 'FAILED';

/** Label, ikon, dan warna untuk status eksekusi dan status langkah (namanya sama). */
export const RUN_STATUS: Record<RunStatus, { label: TextKey; icon: LucideIcon; className: string; spin?: boolean }> = {
  QUEUED: { label: 'Queued', icon: Clock, className: 'bg-logic-soft text-logic' },
  RUNNING: { label: 'Running', icon: Loader2, className: 'bg-primary-soft text-primary-strong', spin: true },
  WAITING: { label: 'Waiting to retry', icon: RotateCw, className: 'bg-trigger-soft text-trigger', spin: true },
  SUCCEEDED: { label: 'Succeeded', icon: Check, className: 'bg-action-soft text-action' },
  FAILED: { label: 'Failed', icon: X, className: 'bg-danger-soft text-danger' },
};
