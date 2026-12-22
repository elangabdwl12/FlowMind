import { useId } from 'react';
import { Link } from 'react-router';
import { motion, useReducedMotion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Pie,
  PieChart,
  ResponsiveContainer,
  Sector,
  Tooltip,
  XAxis,
  YAxis,
  type BarShapeProps,
  type PieSectorShapeProps,
  type TooltipContentProps,
} from 'recharts';
import { ChartColumn } from 'lucide-react';
import { EmptyState } from '@/components/empty-state';
import { Glow } from '@/components/glow';
import { CountUp, EASE } from '@/components/motion';
import { Card } from '@/components/ui/card';
import { ButtonLink } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useRunStats } from '@/features/runs/queries';
import { formatDay, formatDuration } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { RunStats } from '@/lib/types';
import { cn } from '@/lib/utils';

const SUCCEEDED = 'var(--chart-succeeded)';
const FAILED = 'var(--chart-failed)';

/** Grafik eksekusi 14 hari terakhir. Setiap grafik juga punya angka atau tabel yang bisa dibaca pembaca layar. */
export function RunCharts() {
  const stats = useRunStats();
  if (stats.isPending) {
    return <Skeleton className="h-[340px] rounded-2xl" aria-busy="true" aria-label={t('Loading charts')} />;
  }
  if (stats.isError) {
    return (
      <p role="alert" className="text-sm text-danger">
        {stats.error.message}
      </p>
    );
  }
  const { days, totals, workflows } = stats.data;
  if (totals.succeeded + totals.failed === 0) {
    return (
      <Card>
        <EmptyState
          icon={ChartColumn}
          title={t('No runs in the last 14 days')}
          description={t('Run a workflow and its results will be charted here.')}
          action={<ButtonLink to="/workflows">{t('Open workflows')}</ButtonLink>}
        />
      </Card>
    );
  }
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <ChartCard title={t('Runs per day')} className="lg:col-span-2" aside={<Legend />}>
        <RunsPerDay days={days} />
      </ChartCard>
      <ChartCard title={t('Success rate')} glow>
        <SuccessRate totals={totals} />
      </ChartCard>
      <ChartCard title={t('Busiest workflows')} className="lg:col-span-3" aside={<Legend />}>
        <BusiestWorkflows workflows={workflows} />
      </ChartCard>
    </div>
  );
}

function ChartCard({
  title,
  aside,
  glow,
  className,
  children,
}: {
  title: string;
  glow?: boolean;
  aside?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={cn(
        'relative flex flex-col overflow-hidden rounded-2xl border border-border/70 bg-card p-5 shadow-card',
        className,
      )}
    >
      {glow && <Glow />}
      <div className="relative mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div>
          <h2 id={id} className="text-[15px] font-bold tracking-tight">
            {title}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{t('Last 14 days')}</p>
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

const Swatch = ({ color }: { color: string }) => (
  <span aria-hidden="true" className="size-2.5 shrink-0 rounded-[3px]" style={{ background: color }} />
);

function Legend() {
  return (
    <ul className="flex gap-4 text-xs text-muted-foreground">
      <li className="flex items-center gap-1.5">
        <Swatch color={SUCCEEDED} /> {t('Succeeded')}
      </li>
      <li className="flex items-center gap-1.5">
        <Swatch color={FAILED} /> {t('Failed')}
      </li>
    </ul>
  );
}

type Day = RunStats['days'][number];

const GAP = 2;

/**
 * Satu bagian batang bertumpuk. Hanya ujung paling atas tumpukan yang membulat,
 * dan ada celah 2px di antara dua warna agar batasnya jelas tanpa garis tepi.
 */
function StackSegment({ x, y, width, height, fill, isTop }: BarShapeProps & { isTop: boolean }) {
  const h = isTop ? height : height - GAP;
  if (h <= 0) return null;
  const top = isTop ? y : y + GAP;
  const r = isTop ? Math.min(4, h, width / 2) : 0;
  return (
    <path
      fill={fill}
      d={`M${x},${top + h}V${top + r}Q${x},${top} ${x + r},${top}H${x + width - r}Q${x + width},${top} ${x + width},${top + r}V${top + h}Z`}
    />
  );
}

function RunsPerDay({ days }: { days: Day[] }) {
  const reduce = useReducedMotion();
  const axis = { tickLine: false, axisLine: false, tick: { fill: 'var(--muted-foreground)', fontSize: 12 } } as const;
  return (
    <>
      <div className="h-60" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={days} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="date" {...axis} tickFormatter={(d: string) => formatDay(d)} minTickGap={16} dy={6} />
            <YAxis {...axis} width={28} allowDecimals={false} />
            <Tooltip content={DayTooltip} cursor={{ fill: 'var(--surface)', radius: 8 }} />
            <Bar
              dataKey="succeeded"
              stackId="runs"
              fill={SUCCEEDED}
              maxBarSize={24}
              isAnimationActive={!reduce}
              animationDuration={900}
              shape={(p: BarShapeProps) => <StackSegment {...p} isTop={!(p.payload as Day).failed} />}
            />
            <Bar
              dataKey="failed"
              stackId="runs"
              fill={FAILED}
              maxBarSize={24}
              isAnimationActive={!reduce}
              animationBegin={500}
              animationDuration={600}
              shape={(p: BarShapeProps) => <StackSegment {...p} isTop />}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{t('Runs per day')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('Day')}</th>
            <th scope="col">{t('Succeeded')}</th>
            <th scope="col">{t('Failed')}</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d) => (
            <tr key={d.date}>
              <th scope="row">{formatDay(d.date)}</th>
              <td>{d.succeeded}</td>
              <td>{d.failed}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function DayTooltip({ active, payload }: TooltipContentProps) {
  const day = payload?.[0]?.payload as Day | undefined;
  if (!active || !day) return null;
  return (
    <div className="min-w-40 rounded-xl border border-border bg-card px-3 py-2.5 text-[13px] shadow-lift">
      <p className="mb-1.5 font-semibold">{formatDay(day.date, true)}</p>
      <TooltipRow color={SUCCEEDED} label={t('Succeeded')} value={day.succeeded} />
      <TooltipRow color={FAILED} label={t('Failed')} value={day.failed} />
    </div>
  );
}

function TooltipRow({ color, label, value }: { color: string; label: string; value: number }) {
  return (
    <p className="flex items-center gap-2 py-0.5 text-muted-foreground">
      <Swatch color={color} /> {label}
      <span className="ml-auto pl-4 font-semibold tabular-nums text-foreground">{value}</span>
    </p>
  );
}

function SuccessRate({ totals }: { totals: RunStats['totals'] }) {
  const reduce = useReducedMotion();
  const { succeeded, failed, averageMs } = totals;
  const total = succeeded + failed;
  const parts = [
    { name: 'succeeded', value: succeeded, fill: SUCCEEDED },
    { name: 'failed', value: failed, fill: FAILED },
  ].filter((p) => p.value > 0);
  return (
    <div className="relative flex flex-1 flex-col items-center justify-center gap-4">
      <div className="relative size-44">
        <div aria-hidden="true" className="size-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart accessibilityLayer={false}>
              <Pie
                data={parts}
                dataKey="value"
                innerRadius="80%"
                outerRadius="100%"
                startAngle={90}
                endAngle={-270}
                paddingAngle={parts.length > 1 ? 2.5 : 0}
                stroke="none"
                isAnimationActive={!reduce}
                animationBegin={150}
                animationDuration={1100}
                shape={(p: PieSectorShapeProps) => <Sector {...p} cornerRadius={4} />}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <p className="absolute inset-0 flex items-center justify-center text-4xl font-extrabold tracking-tight">
          <CountUp value={(succeeded / total) * 100} format={(n) => `${Math.round(n)}%`} />
        </p>
      </div>
      <div className="text-center text-[13px]">
        <p className="font-semibold">{t('{succeeded} of {total} runs', { succeeded, total })}</p>
        {averageMs !== null && (
          <p className="mt-0.5 text-muted-foreground">
            {t('On average {duration} per run', { duration: formatDuration(averageMs) })}
          </p>
        )}
      </div>
    </div>
  );
}

function BusiestWorkflows({ workflows }: { workflows: RunStats['workflows'] }) {
  const max = Math.max(...workflows.map((w) => w.succeeded + w.failed));
  return (
    <ul className="flex flex-col gap-1">
      {workflows.map((w, i) => {
        const total = w.succeeded + w.failed;
        return (
          <li key={w.id}>
            <Link
              to={`/workflows/${w.id}`}
              className="-mx-2 grid items-center gap-x-4 gap-y-1.5 rounded-xl px-2 py-2 text-[13px] transition-colors hover:bg-muted sm:grid-cols-[220px_1fr]"
              title={`${t('Succeeded')}: ${w.succeeded}, ${t('Failed')}: ${w.failed}`}
            >
              <span className="truncate font-semibold">{w.name}</span>
              <span className="flex items-center gap-3">
                <span aria-hidden="true" className="min-w-0 flex-1">
                  <motion.span
                    className="flex h-3 origin-left gap-0.5"
                    style={{ width: `${(total / max) * 100}%` }}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ delay: 0.3 + i * 0.1, duration: 0.9, ease: EASE }}
                  >
                    {w.succeeded > 0 && (
                      <span
                        className="last:rounded-r"
                        style={{ flexGrow: w.succeeded, flexBasis: 0, background: SUCCEEDED }}
                      />
                    )}
                    {w.failed > 0 && (
                      <span className="rounded-r" style={{ flexGrow: w.failed, flexBasis: 0, background: FAILED }} />
                    )}
                  </motion.span>
                </span>
                <span className="w-24 shrink-0 text-right tabular-nums text-muted-foreground">
                  {total === 1 ? t('1 run') : t('{n} runs', { n: total })}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
