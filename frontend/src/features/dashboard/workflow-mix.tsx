import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Pie, PieChart, ResponsiveContainer, Sector, type PieSectorShapeProps } from 'recharts';
import { GitBranch, Sparkles, Zap, Play, type LucideIcon } from 'lucide-react';
import { CountUp, EASE } from '@/components/motion';
import { KIND_LABEL, STATUS_META, STEP_META, type StepKind } from '@/features/workflows/step-meta';
import { StatusBadge } from '@/features/workflows/step-icons';
import { t } from '@/lib/i18n';
import type { Workflow, WorkflowStatus } from '@/lib/types';
import { cn } from '@/lib/utils';

const KINDS: { kind: StepKind; icon: LucideIcon; color: string }[] = [
  { kind: 'trigger', icon: Zap, color: 'var(--mix-trigger)' },
  { kind: 'ai', icon: Sparkles, color: 'var(--mix-ai)' },
  { kind: 'logic', icon: GitBranch, color: 'var(--mix-logic)' },
  { kind: 'action', icon: Play, color: 'var(--mix-action)' },
];

const whole = (n: number) => String(Math.round(n));

/** Isi kartu ringkasan: jumlah workflow, statusnya, dan terbuat dari langkah apa saja. */
export function WorkflowMix({ workflows }: { workflows: Workflow[] }) {
  const reduce = useReducedMotion();
  const [active, setActive] = useState<StepKind | null>(null);
  const kinds = workflows.flatMap((w) => w.steps.map((s) => STEP_META[s].kind));
  const parts = KINDS.map((k) => ({ ...k, value: kinds.filter((kind) => kind === k.kind).length }));
  const withAi = workflows.filter((w) => w.steps.some((s) => STEP_META[s].kind === 'ai')).length;
  const statuses = (Object.keys(STATUS_META) as WorkflowStatus[])
    .map((status) => ({ status, count: workflows.filter((w) => w.status === status).length }))
    .filter(({ count }) => count > 0);
  const shown = parts.find((p) => p.kind === active);

  return (
    <div className="relative flex h-full flex-col justify-between gap-5 p-6">
      <div className="flex items-start justify-between gap-3">
        <p className="flex items-baseline gap-2">
          <span className="text-5xl font-extrabold leading-none tracking-tight">
            <CountUp value={workflows.length} format={whole} />
          </span>
          <span className="text-sm text-muted-foreground">{t('workflows')}</span>
        </p>
        <ul className="flex flex-wrap justify-end gap-1.5">
          {statuses.map(({ status, count }) => (
            <li key={status} className="flex items-center gap-1 text-xs font-semibold tabular-nums">
              {count} <StatusBadge status={status} />
            </li>
          ))}
        </ul>
      </div>

      <div className="flex items-center gap-5">
        <div className="relative size-32 shrink-0">
          <div aria-hidden="true" className="size-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart accessibilityLayer={false}>
                <Pie
                  data={parts.filter((p) => p.value > 0)}
                  dataKey="value"
                  nameKey="kind"
                  innerRadius="74%"
                  outerRadius="94%"
                  startAngle={90}
                  endAngle={-270}
                  paddingAngle={3}
                  stroke="none"
                  isAnimationActive={!reduce}
                  animationBegin={200}
                  animationDuration={1200}
                  onMouseEnter={(p) => setActive((p.payload as { kind: StepKind }).kind)}
                  onMouseLeave={() => setActive(null)}
                  shape={(p: PieSectorShapeProps) => {
                    const { kind, color } = p.payload as { kind: StepKind; color: string };
                    return (
                      <Sector
                        {...p}
                        fill={color}
                        cornerRadius={4}
                        outerRadius={p.outerRadius + (active === kind ? 4 : 0)}
                        opacity={active && active !== kind ? 0.3 : 1}
                        style={{ transition: 'opacity 0.2s' }}
                      />
                    );
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <p className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-2xl font-extrabold leading-tight tracking-tight">
              {shown ? shown.value : <CountUp value={kinds.length} format={whole} />}
            </span>
            <span className="max-w-20 text-[11px] leading-tight text-muted-foreground">
              {shown ? t(KIND_LABEL[shown.kind]) : t('steps')}
            </span>
          </p>
        </div>
        <ul aria-label={t('steps by kind')} className="flex min-w-0 flex-1 flex-col gap-0.5">
          {parts.map(({ kind, icon: Icon, color, value }, i) => (
            <motion.li
              key={kind}
              initial={{ opacity: 0, x: 18 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.35 + i * 0.1, duration: 0.45, ease: EASE }}
              onMouseEnter={() => setActive(kind)}
              onMouseLeave={() => setActive(null)}
              className={cn(
                'flex items-center gap-2.5 rounded-lg px-1.5 py-1 text-[13px] transition-colors',
                active === kind && 'bg-foreground/8',
              )}
            >
              <span
                className="flex size-6 shrink-0 items-center justify-center rounded-md text-white"
                style={{ background: color }}
              >
                <Icon className="size-3.5" aria-hidden="true" />
              </span>
              <span className="truncate">{t(KIND_LABEL[kind])}</span>
              <span className="ml-auto font-bold tabular-nums">{value}</span>
            </motion.li>
          ))}
        </ul>
      </div>

      <div>
        <p className="flex items-center gap-1.5 text-[13px] font-semibold">
          <Sparkles className="size-4 text-primary" aria-hidden="true" />
          {t('{n} of {total} use AI', { n: withAi, total: workflows.length })}
        </p>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-foreground/10">
          <motion.div
            className="h-full origin-left rounded-full bg-linear-to-r from-(--mix-ai) to-[#2dd4bf]"
            style={{ width: `${(withAi / workflows.length) * 100}%` }}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ delay: 0.6, duration: 1.1, ease: EASE }}
          />
        </div>
      </div>
    </div>
  );
}
