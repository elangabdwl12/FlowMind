import { t, type TextKey } from '@/lib/i18n';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, PencilRuler, Play, Route } from 'lucide-react';
import { EASE, prefersReducedMotion } from '@/components/motion';
import { Badge } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { RecentRuns } from '@/features/runs/recent-runs';
import { RunDialog } from '@/features/runs/run-dialog';
import { useConnections } from '@/features/connections/queries';
import { formatDate, relativeTime } from '@/lib/format';
import type { WorkflowDetail, WorkflowNode } from '@/lib/types';
import { FlowCanvas } from './flow-canvas';
import type { StepState } from './step-node';
import { PublishControls } from './publish-controls';
import { TriggerCard } from './trigger-card';
import { walkPath } from './path';
import { useWorkflow } from './queries';
import { StatusBadge, StepIcon } from './step-icons';
import { KIND_CLASS, KIND_LABEL, STEP_META, TRIGGER_LABEL, stepName } from './step-meta';
import { DeleteWorkflowDialog, WorkflowFormDialog } from './workflow-dialogs';
import { WorkflowMenu } from './workflow-menu';

export function WorkflowDetailPage() {
  const { workflowId = '' } = useParams();
  const workflow = useWorkflow(workflowId);

  if (workflow.isPending) {
    return (
      <div className="flex flex-col gap-5" aria-busy="true" aria-label={t('Loading workflow')}>
        <Skeleton className="h-9 w-80" />
        <Skeleton className="h-[560px] rounded-2xl" />
      </div>
    );
  }
  if (workflow.isError) {
    return (
      <div className="py-20 text-center">
        <p role="alert" className="font-semibold">
          {workflow.error.message}
        </p>
        <ButtonLink to="/workflows" variant="outline" className="mt-5">
          {t('Back to workflows')}
        </ButtonLink>
      </div>
    );
  }
  // key: pindah ke workflow lain memulai pratinjau dan pilihan langkah dari awal.
  return <Detail key={workflow.data.id} workflow={workflow.data} />;
}

const STEP_MS = 750;

function Detail({ workflow }: { workflow: WorkflowDetail }) {
  const navigate = useNavigate();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'edit' | 'delete' | 'run' | null>(null);
  const [branch, setBranch] = useState<'yes' | 'no'>('yes');
  const { states, playing, play, reset } = usePathPreview(workflow, branch);
  const selected = workflow.graph.nodes.find((n) => n.id === selectedId);
  const hasBranch = workflow.graph.edges.some((e) => e.branch);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <Link
            to="/workflows"
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4" /> {t('Workflows')}
          </Link>
          <div className="mt-1.5 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight">{workflow.name}</h1>
            <StatusBadge status={workflow.status} />
          </div>
          {workflow.description && <p className="mt-1 text-sm text-muted-foreground">{workflow.description}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasBranch && (
            <Select
              aria-label={t('Branch to preview')}
              value={branch}
              disabled={playing}
              onChange={(e) => {
                setBranch(e.target.value as 'yes' | 'no');
                reset();
              }}
              className="h-10 w-[146px] sm:w-[168px]"
            >
              <option value="yes">{t('Branch: Yes')}</option>
              <option value="no">{t('Branch: No')}</option>
            </Select>
          )}
          {workflow.canManage && (
            <ButtonLink to={`/workflows/${workflow.id}/builder`} variant="outline" className="max-lg:hidden">
              <PencilRuler /> {t('Open builder')}
            </ButtonLink>
          )}
          <Button variant="outline" onClick={play} disabled={playing}>
            <Route /> {t('Preview path')}
          </Button>
          {workflow.canManage && (
            <Button variant="outline" onClick={() => setDialog('run')}>
              <Play className="fill-current" /> {t('Run')}
            </Button>
          )}
          {workflow.canManage && <PublishControls workflow={workflow} />}
          <WorkflowMenu workflow={workflow} onEdit={() => setDialog('edit')} onDelete={() => setDialog('delete')} />
        </div>
      </div>

      {workflow.trigger !== 'MANUAL' && <TriggerCard workflow={workflow} />}

      <div className="grid overflow-hidden rounded-2xl border border-border/70 bg-card shadow-card lg:grid-cols-[1fr_320px]">
        <div className="h-[480px] bg-background lg:h-[600px]">
          <FlowCanvas graph={workflow.graph} states={states} selectedId={selectedId} onSelect={setSelectedId} />
        </div>
        <aside
          aria-label={t('Details')}
          className="overflow-hidden border-t border-border p-5 lg:border-l lg:border-t-0"
          aria-live="polite"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={selected?.id ?? 'workflow'}
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.22, ease: EASE }}
            >
              {selected ? <StepDetails step={selected} /> : <WorkflowInfo workflow={workflow} />}
            </motion.div>
          </AnimatePresence>
        </aside>
      </div>

      <RunDialog workflow={workflow} open={dialog === 'run'} onOpenChange={(open) => !open && setDialog(null)} />
      <WorkflowFormDialog
        open={dialog === 'edit'}
        onOpenChange={(open) => !open && setDialog(null)}
        workflow={workflow}
      />
      <DeleteWorkflowDialog
        workflow={dialog === 'delete' ? workflow : null}
        onClose={() => setDialog(null)}
        onDeleted={() => navigate('/workflows', { replace: true })}
      />
    </div>
  );
}

/**
 * Pratinjau jalur: langkah menyala bergantian mengikuti cabang yang dipilih.
 * Hanya animasi di layar, tidak menjalankan apa pun di server.
 */
function usePathPreview({ graph }: WorkflowDetail, branch: 'yes' | 'no') {
  const [states, setStates] = useState<Record<string, StepState>>({});
  const [playing, setPlaying] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const reset = () => setStates({});

  const play = () => {
    const path = walkPath(graph, branch);
    const finish = () => {
      const visited = path.flatMap((p) => (p.edgeId ? [p.nodeId, p.edgeId] : [p.nodeId]));
      setStates(
        Object.fromEntries([
          ...graph.nodes.map((n) => [n.id, 'skipped' as const]),
          ...visited.map((id) => [id, 'done' as const]),
        ]),
      );
      setPlaying(false);
    };
    if (prefersReducedMotion()) return finish();

    setPlaying(true);
    const step = (i: number) => {
      if (i === path.length) return finish();
      const next: Record<string, StepState> = {};
      path.slice(0, i + 1).forEach(({ nodeId, edgeId }, j) => {
        const state = j === i ? 'active' : 'done';
        next[nodeId] = state;
        if (edgeId) next[edgeId] = state;
      });
      setStates(next);
      timer.current = setTimeout(() => step(i + 1), STEP_MS);
    };
    step(0);
  };

  return { states, playing, play, reset };
}

const CONFIG_LABEL: Record<string, TextKey> = {
  instructions: 'Instructions',
  output: 'Output fields',
  field: 'Field',
  operator: 'Operator',
  value: 'Value',
  channel: 'Channel',
  message: 'Message',
  url: 'Address',
  connection: 'Connection used',
  fields: 'Extra fields you will send',
  method: 'Method',
  time: 'Time',
};

function StepDetails({ step }: { step: WorkflowNode }) {
  const { kind, label } = STEP_META[step.type];
  const connections = useConnections();
  const config = Object.entries(step.config)
    .filter(([, value]) => value)
    .map(([key, value]) => [
      key,
      key === 'connection' ? (connections.data?.find((c) => c.id === value)?.name ?? '') : value,
    ]);
  return (
    <div>
      <Badge className={KIND_CLASS[kind]}>{t(KIND_LABEL[kind])}</Badge>
      <div className="mt-3 flex items-center gap-3">
        <StepIcon type={step.type} />
        <div>
          <h2 className="font-bold tracking-tight">{stepName(step.name)}</h2>
          <p className="text-xs text-muted-foreground">{t(label)}</p>
        </div>
      </div>
      {config.length > 0 ? (
        <Facts items={config.map(([key, value]) => [CONFIG_LABEL[key] ? t(CONFIG_LABEL[key]) : key, value])} />
      ) : (
        <p className="mt-5 text-[13px] text-muted-foreground">{t('This step has no settings.')}</p>
      )}
    </div>
  );
}

function WorkflowInfo({ workflow }: { workflow: WorkflowDetail }) {
  return (
    <div>
      <h2 className="font-bold tracking-tight">{t('About this workflow')}</h2>
      <p className="mt-1 text-[13px] text-muted-foreground">{t('Select a step on the canvas to see its settings.')}</p>
      <Facts
        items={[
          [t('Starts with'), t(TRIGGER_LABEL[workflow.trigger])],
          [t('Steps'), String(workflow.graph.nodes.length)],
          [t('Created by'), workflow.createdBy?.name ?? t('Former member')],
          [t('Created'), formatDate(workflow.createdAt)],
          [t('Last changed'), relativeTime(workflow.updatedAt)],
        ]}
      />
      <RecentRuns workflowId={workflow.id} />
    </div>
  );
}

function Facts({ items }: { items: [string, string][] }) {
  return (
    <dl className="mt-5 flex flex-col gap-4">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
          <dd className="mt-0.5 break-words text-sm">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
