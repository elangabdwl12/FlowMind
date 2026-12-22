import { t, type TextKey } from '@/lib/i18n';
import { useState } from 'react';
import { Link } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { Plus, Search, SearchX, Workflow as WorkflowIcon } from 'lucide-react';
import { EmptyState } from '@/components/empty-state';
import { EASE } from '@/components/motion';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { relativeTime } from '@/lib/format';
import type { TriggerType, Workflow } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useWorkflows } from './queries';
import { StatusBadge, StepChain } from './step-icons';
import { TRIGGER_LABEL } from './step-meta';
import { DeleteWorkflowDialog, WorkflowFormDialog } from './workflow-dialogs';
import { WorkflowMenu } from './workflow-menu';

type Filter = 'ALL' | TriggerType;
const FILTERS: { value: Filter; label: TextKey }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'WEBHOOK', label: TRIGGER_LABEL.WEBHOOK },
  { value: 'SCHEDULE', label: TRIGGER_LABEL.SCHEDULE },
  { value: 'MANUAL', label: TRIGGER_LABEL.MANUAL },
];

export function WorkflowsPage() {
  const workflows = useWorkflows();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Workflow | null>(null);
  const [deleting, setDeleting] = useState<Workflow | null>(null);

  const q = query.trim().toLowerCase();
  const visible = (workflows.data ?? []).filter(
    (w) => (filter === 'ALL' || w.trigger === filter) && `${w.name} ${w.description ?? ''}`.toLowerCase().includes(q),
  );
  const newButton = (
    <Button onClick={() => setCreating(true)}>
      <Plus /> {t('New workflow')}
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('Workflows')}
        description={t('Each workflow starts with one trigger and runs its steps in order.')}
        actions={newButton}
      />

      {workflows.isPending ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label={t('Loading workflows')}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[212px] rounded-2xl" />
          ))}
        </div>
      ) : workflows.isError ? (
        <p role="alert" className="text-sm text-danger">
          {workflows.error.message}
        </p>
      ) : workflows.data.length === 0 ? (
        <Card>
          <EmptyState
            icon={WorkflowIcon}
            title={t('No workflows yet')}
            description={t('Start from a template or build one from scratch. New workflows open as drafts.')}
            action={newButton}
          />
        </Card>
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative sm:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                aria-label={t('Filter workflows')}
                placeholder={t('Filter by name or description')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-10 pl-9"
              />
            </div>
            <div
              role="group"
              aria-label={t('Filter by trigger')}
              className="flex gap-1 self-start rounded-xl bg-muted p-1"
            >
              {FILTERS.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                  className={cn(
                    'relative rounded-lg px-3 py-1.5 text-[13px] font-semibold transition-colors',
                    filter === value ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {filter === value && (
                    <motion.span
                      layoutId="trigger-filter"
                      className="absolute inset-0 rounded-lg bg-card shadow-card"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    />
                  )}
                  <span className="relative">{t(label)}</span>
                </button>
              ))}
            </div>
          </div>

          {visible.length === 0 ? (
            <Card>
              <EmptyState
                icon={SearchX}
                title={t('No workflow matches')}
                description={t('Try another word or trigger.')}
                action={
                  <Button
                    variant="outline"
                    onClick={() => {
                      setQuery('');
                      setFilter('ALL');
                    }}
                  >
                    {t('Clear filters')}
                  </Button>
                }
              />
            </Card>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label={t('Workflows')}>
              {/* popLayout: kartu yang tersaring keluar, kartu lain meluncur mengisi tempatnya. */}
              <AnimatePresence mode="popLayout">
                {visible.map((w, i) => (
                  <motion.li
                    key={w.id}
                    layout
                    initial={{ opacity: 0, y: 28 }}
                    animate={{ opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE, delay: i * 0.07 } }}
                    exit={{ opacity: 0, scale: 0.92, transition: { duration: 0.2 } }}
                    whileHover={{ y: -5, transition: { duration: 0.25, ease: EASE } }}
                  >
                    <WorkflowCard workflow={w} onEdit={() => setEditing(w)} onDelete={() => setDeleting(w)} />
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          )}
        </>
      )}

      <WorkflowFormDialog open={creating} onOpenChange={setCreating} />
      <WorkflowFormDialog
        open={!!editing}
        onOpenChange={(open) => !open && setEditing(null)}
        workflow={editing ?? undefined}
      />
      <DeleteWorkflowDialog workflow={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}

function WorkflowCard({
  workflow: w,
  onEdit,
  onDelete,
}: {
  workflow: Workflow;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <article className="group relative flex h-full flex-col rounded-2xl border border-border/70 bg-card p-5 shadow-card transition-[border-color,box-shadow] duration-200 hover:border-primary/50 hover:shadow-lift">
      <div className="flex items-start justify-between gap-2">
        <StepChain steps={w.steps} />
        {/* z-10: menu tetap bisa diklik di atas tautan yang menutupi seluruh kartu */}
        <div className="relative z-10 -mr-1.5 -mt-0.5">
          <WorkflowMenu workflow={w} onEdit={onEdit} onDelete={onDelete} />
        </div>
      </div>
      <h2 className="mt-4 text-[15px] font-bold tracking-tight">
        <Link to={`/workflows/${w.id}`} className="after:absolute after:inset-0 after:rounded-2xl">
          {w.name}
        </Link>
      </h2>
      <p className="mt-1 line-clamp-2 text-[13px] text-muted-foreground">{w.description}</p>
      <div className="mt-auto flex items-center justify-between gap-3 pt-5 text-xs text-muted-foreground">
        <StatusBadge status={w.status} />
        <span className="truncate">
          {w.createdBy?.name ?? t('Former member')}, {relativeTime(w.updatedAt)}
        </span>
      </div>
    </article>
  );
}
