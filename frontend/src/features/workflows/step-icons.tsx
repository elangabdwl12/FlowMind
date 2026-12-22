import { t } from '@/lib/i18n';
import { motion, useReducedMotion } from 'motion/react';
import { Badge } from '@/components/ui/badge';
import type { NodeType, WorkflowStatus } from '@/lib/types';
import { cn } from '@/lib/utils';
import { KIND_CLASS, STATUS_META, STEP_META } from './step-meta';

export function StepIcon({ type, className }: { type: NodeType; className?: string }) {
  const { icon: Icon, kind } = STEP_META[type];
  return (
    <span
      className={cn('flex size-9 shrink-0 items-center justify-center rounded-[10px]', KIND_CLASS[kind], className)}
    >
      <Icon className="size-[18px]" aria-hidden="true" />
    </span>
  );
}

/**
 * Deretan ikon langkah yang tersambung garis. Saat kartu induk (class "group") disorot,
 * satu titik cahaya mengalir di sepanjang garis.
 */
export function StepChain({ steps }: { steps: NodeType[] }) {
  const reduce = useReducedMotion();
  return (
    <div
      role="img"
      aria-label={t('Steps: {steps}', { steps: steps.map((s) => t(STEP_META[s].label)).join(', ') })}
      className="relative flex w-fit items-center"
    >
      {steps.map((type, i) => (
        <div key={i} className="flex items-center">
          {i > 0 && (
            <motion.span
              className="h-0.5 w-4 origin-left bg-border"
              initial={reduce ? false : { scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ delay: 0.25 + i * 0.09, duration: 0.25 }}
            />
          )}
          <motion.span
            className="relative z-10"
            initial={reduce ? false : { scale: 0, rotate: -20 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ delay: 0.2 + i * 0.09, type: 'spring', stiffness: 420, damping: 20 }}
          >
            <StepIcon type={type} />
          </motion.span>
        </div>
      ))}
      <span
        aria-hidden="true"
        className="absolute left-3 top-1/2 h-0.5 w-6 -translate-y-1/2 rounded-full bg-primary opacity-0 motion-safe:group-hover:animate-[chain-flow_1.1s_linear_infinite]"
      />
    </div>
  );
}

export function StatusBadge({ status }: { status: WorkflowStatus }) {
  const { label, className } = STATUS_META[status];
  return <Badge className={className}>{t(label)}</Badge>;
}
