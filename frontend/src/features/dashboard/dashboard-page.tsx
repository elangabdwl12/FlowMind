import { t } from '@/lib/i18n';
import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router';
import { motion } from 'motion/react';
import { ArrowRight, Plus, Sparkles } from 'lucide-react';
import { EmptyState } from '@/components/empty-state';
import { Glow } from '@/components/glow';
import { EASE, Stagger } from '@/components/motion';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useCurrentWorkspace } from '@/context/workspace';
import { useAuth } from '@/context/auth';
import { useWorkflows } from '@/features/workflows/queries';
import { StatusBadge, StepChain, StepIcon } from '@/features/workflows/step-icons';
import { TRIGGER_LABEL } from '@/features/workflows/step-meta';
import { AiUsage } from './ai-usage';
import { WorkflowFormDialog } from '@/features/workflows/workflow-dialogs';
import { relativeTime } from '@/lib/format';
import type { NodeType, TriggerType, Workflow } from '@/lib/types';

const TRIGGERS: { type: TriggerType; icon: NodeType }[] = [
  { type: 'WEBHOOK', icon: 'trigger.webhook' },
  { type: 'SCHEDULE', icon: 'trigger.schedule' },
  { type: 'MANUAL', icon: 'trigger.manual' },
];

// Recharts cukup besar, jadi grafik dimuat setelah isi dashboard yang lain tampil.
const RunCharts = lazy(() => import('./run-charts').then((m) => ({ default: m.RunCharts })));
const WorkflowMix = lazy(() => import('./workflow-mix').then((m) => ({ default: m.WorkflowMix })));

/** Ringkasan workflow dan grafik eksekusi 14 hari terakhir. */
export function DashboardPage() {
  const { user } = useAuth();
  const workspace = useCurrentWorkspace();
  const workflows = useWorkflows();
  const [creating, setCreating] = useState(false);
  const newButton = (
    <Button onClick={() => setCreating(true)}>
      <Plus /> {t('New workflow')}
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('Welcome back, {name}', { name: user?.name.split(' ')[0] ?? '' })}
        description={t('Here is what {name} is building.', { name: workspace.name })}
        actions={newButton}
      />
      {workflows.isPending ? (
        <div className="grid gap-4 lg:grid-cols-3" aria-busy="true" aria-label={t('Loading dashboard')}>
          <Skeleton className="h-64 rounded-2xl lg:col-span-2" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      ) : workflows.isError ? (
        <p role="alert" className="text-sm text-danger">
          {workflows.error.message}
        </p>
      ) : workflows.data.length === 0 ? (
        <Card>
          <EmptyState
            icon={Sparkles}
            title={t('Create your first workflow')}
            description={t('Pick a template, see how the steps connect, and make it yours.')}
            action={newButton}
          />
        </Card>
      ) : (
        <Overview workflows={workflows.data} />
      )}
      <WorkflowFormDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}

function Overview({ workflows }: { workflows: Workflow[] }) {
  const [latest] = workflows; // API mengurutkan dari yang terakhir diubah

  return (
    <Stagger className="grid gap-4 lg:grid-cols-3">
      <Card className="group relative overflow-hidden border-0 !bg-[#2b45e0] text-white lg:col-span-2">
        <Glow tone="vivid" />
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-25 [background-image:radial-gradient(rgb(255_255_255/0.7)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_left,black,transparent_70%)]"
        />
        <div className="relative flex h-full flex-col p-6 sm:p-7">
          <p className="text-sm text-white/85">{t('Last changed {when}', { when: relativeTime(latest.updatedAt) })}</p>
          <h2 className="mt-1.5 max-w-lg text-2xl font-extrabold leading-tight tracking-tight">{latest.name}</h2>
          <div className="mb-7 mt-6">
            <StepChain steps={latest.steps} />
          </div>
          <Link
            to={`/workflows/${latest.id}`}
            className="mt-auto inline-flex w-fit items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#1c31b0] transition-transform duration-200 hover:-translate-y-0.5"
          >
            {t('Open workflow')} <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </Card>

      <Card className="relative overflow-hidden">
        <Glow tone="bright" />
        <Suspense fallback={<div className="h-[340px]" />}>
          <WorkflowMix workflows={workflows} />
        </Suspense>
      </Card>

      <div className="lg:col-span-3">
        <Suspense fallback={<Skeleton className="h-[340px] rounded-2xl" />}>
          <RunCharts />
        </Suspense>
      </div>

      <div className="grid gap-4 lg:col-span-3 lg:grid-cols-2 xl:grid-cols-[1.3fr_1fr_1fr]">
        <Card className="lg:col-span-2 xl:col-span-1">
          <CardHeader>
            <CardTitle>{t('Recently changed')}</CardTitle>
            <Link to="/workflows" className="text-[13px] font-semibold text-primary hover:underline">
              {t('All workflows')}
            </Link>
          </CardHeader>
          <CardContent className="pb-3 pt-2">
            <ul className="divide-y divide-border">
              {workflows.slice(0, 5).map((w, i) => (
                <motion.li
                  key={w.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.3 + i * 0.07, duration: 0.45, ease: EASE }}
                >
                  <Link
                    to={`/workflows/${w.id}`}
                    className="group -mx-2 flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-muted"
                  >
                    <StepIcon type={w.steps[0]} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{w.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {w.createdBy?.name ?? t('Former member')}, {relativeTime(w.updatedAt)}
                      </span>
                    </span>
                    <StatusBadge status={w.status} />
                  </Link>
                </motion.li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <AiUsage />
        <Card>
          <CardHeader>
            <CardTitle>{t('How they start')}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            {TRIGGERS.map(({ type, icon }, i) => {
              const count = workflows.filter((w) => w.trigger === type).length;
              return (
                <div key={type} className="flex items-center gap-3">
                  <StepIcon type={icon} />
                  <div className="flex-1">
                    <p className="flex justify-between text-[13px] font-semibold">
                      {t(TRIGGER_LABEL[type])} <span className="tabular-nums">{count}</span>
                    </p>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                      <motion.div
                        className="h-full origin-left rounded-full bg-primary"
                        style={{ width: `${(count / workflows.length) * 100}%` }}
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ delay: 0.4 + i * 0.12, duration: 0.9, ease: EASE }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </Stagger>
  );
}
