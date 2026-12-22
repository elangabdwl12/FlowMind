import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { EASE } from '@/components/motion';
import { Badge } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { FlowCanvas } from '@/features/workflows/flow-canvas';
import { StepIcon } from '@/features/workflows/step-icons';
import { stepName } from '@/features/workflows/step-meta';
import { formatDateTime, formatElapsed, formatNumber } from '@/lib/format';
import { t, translate, type TextKey } from '@/lib/i18n';
import type { RunDetail, RunStep, StepData, TriggerType, WorkflowNode } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useRun, useStartRun } from './queries';
import { RunStatusIcon } from './run-badge';
import { isActive, RUN_STATUS } from './run-status';
import { canvasStates } from './run-view';
import { useLiveRun } from './use-live-run';

const STARTED_BY: Record<TriggerType, TextKey> = {
  MANUAL: 'Started by a former member',
  WEBHOOK: 'Started by a webhook',
  SCHEDULE: 'Started on schedule',
};

export function RunDetailPage() {
  const { runId = '' } = useParams();
  const run = useRun(runId);

  if (run.isPending) {
    return (
      <div className="flex flex-col gap-5" aria-busy="true" aria-label={t('Loading run')}>
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-[480px] rounded-2xl" />
      </div>
    );
  }
  if (!run.data) {
    return (
      <div className="py-20 text-center">
        <p role="alert" className="font-semibold">
          {run.error?.message}
        </p>
        <ButtonLink to="/runs" variant="outline" className="mt-5">
          {t('Back to runs')}
        </ButtonLink>
      </div>
    );
  }
  // key: "Run again" membuka eksekusi lain, jadi pemutaran dimulai dari awal.
  return <Detail key={run.data.id} latest={run.data} />;
}

function Detail({ latest }: { latest: RunDetail }) {
  const run = useLiveRun(latest);
  const navigate = useNavigate();
  const from = useLocation().state as { search?: string } | null; // filter riwayat saat halaman ini dibuka
  const start = useStartRun();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const nodes = new Map(run.graph.nodes.map((n) => [n.id, n]));
  const active = isActive(run);

  const runAgain = () =>
    start.mutate(
      {
        workflowId: run.workflow.id,
        data: run.input,
      },
      { onSuccess: (next) => navigate(`/runs/${next.id}`, { state: from }), onError: (e) => toast.error(e.message) },
    );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <Link
            to={`/runs${from?.search ?? ''}`}
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4" /> {t('Runs')}
          </Link>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight">
            <Link to={`/workflows/${run.workflow.id}`} className="hover:text-primary">
              {run.workflow.name}
            </Link>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatDateTime(run.createdAt)}
            {', '}
            {run.startedBy ? t('Started by {name}', { name: run.startedBy.name }) : t(STARTED_BY[run.source])}
          </p>
        </div>
        {run.canRun && (
          <Button
            onClick={runAgain}
            disabled={active}
            loading={start.isPending}
            title={t('Uses the same input with the latest version of the workflow')}
          >
            {!start.isPending && <RotateCcw />} {t('Run again')}
          </Button>
        )}
      </div>

      <StatusBanner run={run} nodes={nodes} />

      <div className="grid gap-5 lg:grid-cols-[1fr_400px]">
        {/* Di HP riwayat langkah tampil lebih dulu; kanvas hanya pelengkap. */}
        <section
          aria-label={t('Run progress')}
          className="order-last h-[420px] overflow-hidden rounded-2xl border border-border/70 bg-background shadow-card lg:order-none lg:h-[620px]"
        >
          <FlowCanvas graph={run.graph} states={canvasStates(run)} selectedId={selectedId} onSelect={setSelectedId} />
        </section>
        <section aria-label={t('Step history')}>
          <ol className="flex flex-col">
            <AnimatePresence initial={false}>
              {run.steps.map((step, i) => {
                const node = nodes.get(step.nodeId);
                return (
                  node && (
                    <StepItem
                      key={step.nodeId}
                      step={step}
                      node={node}
                      nextAttemptAt={run.nextAttemptAt}
                      last={i === run.steps.length - 1}
                      selected={selectedId === step.nodeId}
                    />
                  )
                );
              })}
            </AnimatePresence>
          </ol>
        </section>
      </div>
    </div>
  );
}

function StatusBanner({ run, nodes }: { run: RunDetail; nodes: Map<string, WorkflowNode> }) {
  const step = run.steps.at(-1);
  const name = (step && nodes.get(step.nodeId)?.name) ?? '';
  const title = {
    QUEUED: () => t('Waiting for its turn'),
    RUNNING: () => (name ? t('Running: {step}', { step: name }) : t('Running in progress')),
    WAITING: () => t('Waiting to retry'),
    SUCCEEDED: () => t('Succeeded in {duration}', { duration: formatElapsed(run.startedAt!, run.finishedAt!) }),
    FAILED: () => t('Failed at: {step}', { step: name }),
  }[run.status]();

  return (
    <div
      role="status"
      data-run-status={run.status}
      className={cn(
        'relative flex items-center gap-4 overflow-hidden rounded-2xl p-5 transition-colors duration-500',
        RUN_STATUS[run.status].className,
      )}
    >
      {isActive(run) && (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-transparent via-card/70 to-transparent motion-safe:animate-[run-sweep_1.6s_ease-in-out_infinite] motion-reduce:hidden"
        />
      )}
      <RunStatusIcon status={run.status} className="relative size-12 bg-card [&_svg]:size-6" />
      <div className="relative min-w-0">
        {/* mode="wait": judul lama naik keluar sebelum judul baru masuk dari bawah. */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.p
            key={title}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.16 }}
            className="text-lg font-bold tracking-tight"
          >
            {title}
          </motion.p>
        </AnimatePresence>
        {run.error && <p className="text-sm">{translate(run.error)}</p>}
      </div>
    </div>
  );
}

function StepItem({
  step,
  node,
  nextAttemptAt,
  last,
  selected,
}: {
  step: RunStep;
  node: WorkflowNode;
  nextAttemptAt: string | null;
  last: boolean;
  selected: boolean;
}) {
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [selected]);

  return (
    <motion.li
      ref={ref}
      initial={{ opacity: 0, x: 32 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.4, ease: EASE }}
      className="relative flex gap-3 pb-4"
    >
      {!last && (
        <motion.span
          aria-hidden="true"
          className="absolute bottom-0 left-[17px] top-9 w-0.5 origin-top bg-action/40"
          initial={{ scaleY: 0 }}
          animate={{ scaleY: 1 }}
          transition={{ duration: 0.3 }}
        />
      )}
      <RunStatusIcon status={step.status} />
      <div
        className={cn(
          'min-w-0 flex-1 rounded-2xl border bg-card p-4 shadow-card transition-[border-color,box-shadow] duration-200',
          selected ? 'border-primary ring-[3px] ring-primary-soft' : 'border-border/70',
        )}
      >
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-bold tracking-tight">{stepName(node.name)}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t(RUN_STATUS[step.status].label)}
              {step.finishedAt && `, ${formatElapsed(step.startedAt, step.finishedAt)}`}
              {step.attempts > 1 && `, ${t('{n} attempts', { n: step.attempts })}`}
              {step.aiTokens !== null && `, ${t('{n} AI tokens', { n: formatNumber(step.aiTokens) })}`}
            </p>
          </div>
          {step.simulated && <Badge className="bg-trigger-soft text-trigger">{t('Simulated')}</Badge>}
          <StepIcon type={node.type} className="size-8" />
        </div>
        {step.error && (
          <p className="mt-3 rounded-xl bg-danger-soft px-3 py-2 text-[13px] text-danger">{translate(step.error)}</p>
        )}
        {step.status === 'WAITING' && nextAttemptAt && <Countdown until={nextAttemptAt} />}
        {step.output && <DataTable label={t('Output')} data={step.output} />}
        {Object.keys(step.input).length > 0 && (
          <details className="group mt-3">
            <summary className="flex w-fit cursor-pointer list-none items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
              <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" /> {t('Input')}
            </summary>
            <DataTable label={t('Input')} data={step.input} />
          </details>
        )}
      </div>
    </motion.li>
  );
}

function DataTable({ label, data }: { label: string; data: StepData }) {
  const rows = Object.entries(data);
  return (
    <dl aria-label={label} className="mt-3 flex flex-col gap-1.5 rounded-xl bg-background px-3 py-2.5 text-[13px]">
      {rows.length === 0 && <dd className="text-muted-foreground">{t('No data')}</dd>}
      {rows.map(([key, value]) => (
        <div key={key} className="flex gap-3">
          <dt className="w-24 shrink-0 truncate font-mono text-xs leading-5 text-muted-foreground" title={key}>
            {key}
          </dt>
          <dd className="min-w-0 flex-1 whitespace-pre-wrap break-words">{String(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Countdown({ until }: { until: string }) {
  const left = () => Math.max(0, Math.ceil((new Date(until).getTime() - Date.now()) / 1000));
  const [seconds, setSeconds] = useState(left);
  useEffect(() => {
    const timer = setInterval(() => setSeconds(left), 250);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- left hanya bergantung pada until
  }, [until]);
  return (
    <p className="mt-3 text-[13px] font-semibold tabular-nums text-trigger">
      {seconds > 0 ? t('Trying again in {n} s', { n: seconds }) : t('Trying again now')}
    </p>
  );
}
