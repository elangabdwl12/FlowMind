import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { motion } from 'motion/react';
import { Check, RotateCw, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { EASE } from '@/components/motion';
import { t, type Lang, type TextKey } from '@/lib/i18n';
import type { WorkflowNode } from '@/lib/types';
import { cn } from '@/lib/utils';
import { StepIcon } from './step-icons';
import { STEP_META, stepName } from './step-meta';

export type StepState = 'active' | 'waiting' | 'done' | 'failed' | 'skipped';

/** Lencana kecil di ujung kanan langkah yang sudah punya hasil. */
const STATE_BADGE: Partial<Record<StepState, { icon: LucideIcon; className: string }>> = {
  done: { icon: Check, className: 'bg-action' },
  waiting: { icon: RotateCw, className: 'bg-trigger motion-safe:animate-[spin_2s_linear_infinite]' },
  failed: { icon: X, className: 'bg-danger' },
};

type StepNodeData = {
  step: WorkflowNode;
  order: number;
  state?: StepState;
  lang: Lang;
  /** Hanya di Builder: titik sambung terlihat, dan kondisi punya dua (Ya dan Tidak). */
  editable?: boolean;
  /** Hanya di Builder: alasan langkah ini belum bisa berjalan. */
  problem?: TextKey;
};
export type StepNode = Node<StepNodeData, 'step'>;

export function StepNodeView({ data: { step, order, state, editable, problem }, selected }: NodeProps<StepNode>) {
  const badge = state && STATE_BADGE[state];
  return (
    <>
      {/* Titik sambung di luar elemen yang beranimasi, agar React Flow mengukur posisi akhirnya. */}
      {!step.type.startsWith('trigger.') && (
        <Handle type="target" position={Position.Top} className={editable ? 'flow-handle' : '!opacity-0'} />
      )}
      {editable && step.type === 'logic.condition' ? (
        <>
          <Handle id="yes" type="source" position={Position.Bottom} className="flow-handle" style={{ left: '30%' }} />
          <Handle id="no" type="source" position={Position.Bottom} className="flow-handle" style={{ left: '70%' }} />
        </>
      ) : (
        <Handle type="source" position={Position.Bottom} className={editable ? 'flow-handle' : '!opacity-0'} />
      )}
      <motion.div
        data-state={state}
        initial={{ opacity: 0, y: 24, scale: 0.9 }}
        animate={{ opacity: state === 'skipped' ? 0.45 : 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: EASE, delay: state ? 0 : order * 0.1 }}
        className={cn(
          'flex h-[76px] items-center gap-3 rounded-[14px] border-[1.5px] border-border bg-card px-3 text-left shadow-card transition-[border-color,box-shadow] duration-200',
          selected && 'border-primary ring-[3px] ring-primary-soft',
          state === 'active' && 'border-primary motion-safe:animate-[step-halo_1s_ease-out_infinite]',
          problem && !state && 'border-dashed border-trigger',
          state === 'done' && 'border-action',
          state === 'waiting' && 'border-trigger',
          state === 'failed' && 'border-danger motion-safe:animate-[step-shake_0.45s_ease-out]',
        )}
      >
        <StepIcon type={step.type} className="size-10" />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-sm font-semibold">{stepName(step.name)}</span>
          <span className="mt-0.5 block truncate text-xs text-muted-foreground">{t(STEP_META[step.type].label)}</span>
        </span>
        {problem && !state && (
          <TriangleAlert className="size-4 shrink-0 text-trigger" aria-label={t(problem)} role="img" />
        )}
        {badge && (
          <motion.span
            key={state}
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 500, damping: 18 }}
            className={cn('flex size-5 shrink-0 items-center justify-center rounded-full text-card', badge.className)}
          >
            <badge.icon className="size-3" strokeWidth={3.5} />
          </motion.span>
        )}
      </motion.div>
    </>
  );
}
