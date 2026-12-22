import { Link, useLocation, useSearchParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight, History, SearchX } from 'lucide-react';
import { EmptyState } from '@/components/empty-state';
import { EASE } from '@/components/motion';
import { PageHeader } from '@/components/page-header';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useWorkflows } from '@/features/workflows/queries';
import { TRIGGER_LABEL } from '@/features/workflows/step-meta';
import { dayLabel, formatDateTime, formatElapsed, relativeTime } from '@/lib/format';
import { t, translate, type TextKey } from '@/lib/i18n';
import type { Run, TriggerType } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useRuns, type RunFilter } from './queries';
import { RunBadge, RunStatusIcon } from './run-badge';

const FILTERS: { value: RunFilter; label: TextKey }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'ACTIVE', label: 'In progress' },
  { value: 'SUCCEEDED', label: 'Succeeded' },
  { value: 'FAILED', label: 'Failed' },
];

const SOURCES: TriggerType[] = ['MANUAL', 'WEBHOOK', 'SCHEDULE'];
const PERIODS: { days: number; label: TextKey }[] = [
  { days: 1, label: 'Last 24 hours' },
  { days: 7, label: 'Last 7 days' },
  { days: 30, label: 'Last 30 days' },
];

export function RunsPage() {
  // Filter disimpan di alamat halaman, jadi tidak hilang saat kembali dari detail dan bisa dibagikan.
  const [params, setParams] = useSearchParams();
  const setFilter = (key: string, value: string) =>
    setParams(
      (old) => {
        if (value) old.set(key, value);
        else old.delete(key);
        return old;
      },
      { replace: true },
    );
  const status = FILTERS.find((f) => f.value === params.get('status'))?.value ?? 'ALL';
  const workflowId = params.get('workflow') ?? '';
  const source = SOURCES.find((s) => s === params.get('source'));
  const days = PERIODS.find((p) => p.days === Number(params.get('days')))?.days;
  const workflows = useWorkflows();
  const runs = useRuns({ status, workflowId: workflowId || undefined, source, days });
  const items = runs.data?.pages.flatMap((p) => p.items) ?? [];
  const filtered = status !== 'ALL' || !!workflowId || !!source || !!days;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('Runs')} description={t('Every run is recorded here, step by step.')} />

      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div
          role="group"
          aria-label={t('Filter by status')}
          className="flex max-w-full gap-1 self-start overflow-x-auto rounded-xl bg-muted p-1"
        >
          {FILTERS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={status === value}
              onClick={() => setFilter('status', value === 'ALL' ? '' : value)}
              className={cn(
                'relative whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] font-semibold transition-colors',
                status === value ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {status === value && (
                <motion.span
                  layoutId="run-filter"
                  className="absolute inset-0 rounded-lg bg-card shadow-card"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              )}
              <span className="relative">{t(label)}</span>
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:w-[36rem]">
          <Select
            aria-label={t('Filter by workflow')}
            value={workflowId}
            onChange={(e) => setFilter('workflow', e.target.value)}
            className="col-span-2 h-10 sm:col-span-1"
          >
            <option value="">{t('All workflows in this workspace')}</option>
            {workflows.data?.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </Select>
          <Select
            aria-label={t('Filter by how it started')}
            value={source ?? ''}
            onChange={(e) => setFilter('source', e.target.value)}
            className="h-10"
          >
            <option value="">{t('Started any way')}</option>
            {SOURCES.map((s) => (
              <option key={s} value={s}>
                {t(TRIGGER_LABEL[s])}
              </option>
            ))}
          </Select>
          <Select
            aria-label={t('Filter by time')}
            value={days ?? ''}
            onChange={(e) => setFilter('days', e.target.value)}
            className="h-10"
          >
            <option value="">{t('Any time')}</option>
            {PERIODS.map((p) => (
              <option key={p.days} value={p.days}>
                {t(p.label)}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {runs.isPending ? (
        <div className="flex flex-col gap-2" aria-busy="true" aria-label={t('Loading runs')}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[68px] rounded-2xl" />
          ))}
        </div>
      ) : runs.isError ? (
        <p role="alert" className="text-sm text-danger">
          {runs.error.message}
        </p>
      ) : items.length === 0 ? (
        <Card>
          {filtered ? (
            <EmptyState
              icon={SearchX}
              title={t('No run matches')}
              description={t('Try other filters.')}
              action={
                <Button variant="outline" onClick={() => setParams({}, { replace: true })}>
                  {t('Clear filters')}
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={History}
              title={t('No runs yet')}
              description={t('Open a workflow and press Run to see its steps light up.')}
              action={<ButtonLink to="/workflows">{t('Open workflows')}</ButtonLink>}
            />
          )}
        </Card>
      ) : (
        <>
          <Card className="overflow-hidden">
            <ul className="divide-y divide-border" aria-label={t('Runs')}>
              {/* Eksekusi baru meluncur masuk di atas; baris lain bergeser turun. */}
              <AnimatePresence mode="popLayout">
                {items.map((run, i) => (
                  <motion.li
                    key={run.id}
                    layout="position"
                    initial={{ opacity: 0, x: -24 }}
                    animate={{ opacity: 1, x: 0, transition: { duration: 0.45, ease: EASE, delay: (i % 20) * 0.04 } }}
                    exit={{ opacity: 0, transition: { duration: 0.15 } }}
                  >
                    {dayLabel(run.createdAt) !== (i > 0 && dayLabel(items[i - 1].createdAt)) && (
                      <h2 className="border-b border-border bg-muted px-4 py-2 text-xs font-semibold text-muted-foreground">
                        {dayLabel(run.createdAt)}
                      </h2>
                    )}
                    <RunRow run={run} />
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </Card>
          {runs.hasNextPage && (
            <Button
              variant="outline"
              className="self-center"
              loading={runs.isFetchingNextPage}
              onClick={() => void runs.fetchNextPage()}
            >
              {t('Load more')}
            </Button>
          )}
        </>
      )}
    </div>
  );
}

function RunRow({ run }: { run: Run }) {
  const { search } = useLocation();
  return (
    <Link
      to={`/runs/${run.id}`}
      state={{ search }}
      className="group flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-muted"
    >
      <RunStatusIcon status={run.status} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{run.workflow.name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {run.error
            ? translate(run.error)
            : [t(TRIGGER_LABEL[run.source]), run.startedBy?.name].filter(Boolean).join(', ')}
        </span>
      </span>
      <span className="hidden sm:block">
        <RunBadge status={run.status} />
      </span>
      <span className="w-24 shrink-0 text-right text-xs text-muted-foreground" title={formatDateTime(run.createdAt)}>
        <span className="block">{relativeTime(run.createdAt)}</span>
        {run.startedAt && run.finishedAt && (
          <span className="block tabular-nums">{formatElapsed(run.startedAt, run.finishedAt)}</span>
        )}
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1" />
    </Link>
  );
}
