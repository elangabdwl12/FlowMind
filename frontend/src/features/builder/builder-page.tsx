import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ReactFlowProvider, useReactFlow } from '@xyflow/react';
import { ArrowLeft, Check, CloudOff, Loader2, Monitor, Play, Redo2, Undo2, WandSparkles } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/empty-state';
import { Button, ButtonLink } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useRun } from '@/features/runs/queries';
import { RunDialog } from '@/features/runs/run-dialog';
import { canvasStates } from '@/features/runs/run-view';
import { useLiveRun } from '@/features/runs/use-live-run';
import { useWorkflow } from '@/features/workflows/queries';
import { PublishControls } from '@/features/workflows/publish-controls';
import { StatusBadge, StepIcon } from '@/features/workflows/step-icons';
import { STEP_META } from '@/features/workflows/step-meta';
import type { StepState } from '@/features/workflows/step-node';
import { t, type TextKey } from '@/lib/i18n';
import type { NodeType, TriggerType, WorkflowDetail, WorkflowGraph } from '@/lib/types';
import { cn } from '@/lib/utils';
import { BuilderCanvas, type Selection } from './builder-canvas';
import { DRAG_TYPE, FIT_VIEW } from './canvas-config';
import * as edit from './edit-graph';
import { Inspector } from './inspector';
import { TestPanel } from './test-panel';
import { useAutosave, type SaveState } from './use-autosave';
import { useHistory } from './use-history';

export function BuilderPage() {
  const { workflowId = '' } = useParams();
  const workflow = useWorkflow(workflowId, { fresh: true });
  // Dinaikkan setelah konflik, agar Builder dibuka ulang dengan versi terbaru.
  const [session, setSession] = useState(0);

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
  // Data dari cache bisa sudah lama; mengedit versi lama pasti berakhir konflik.
  if (!workflow.data || !workflow.isFetchedAfterMount) {
    return <Skeleton className="h-[70vh] rounded-2xl" aria-busy="true" aria-label={t('Loading workflow')} />;
  }
  const viewLink = <ButtonLink to={`/workflows/${workflowId}`}>{t('View workflow')}</ButtonLink>;
  if (!workflow.data.canManage) {
    return (
      <EmptyState
        icon={Monitor}
        title={t('You can only view this workflow')}
        description={t('Members can only change workflows they created')}
        action={viewLink}
      />
    );
  }
  return (
    <>
      <EmptyState
        className="lg:hidden"
        icon={Monitor}
        title={t('The builder needs a wider screen')}
        description={t(
          'Open this page on a computer to change the steps. You can still view and run the workflow here.',
        )}
        action={viewLink}
      />
      <ReactFlowProvider>
        <Builder
          key={`${workflowId}:${session}`}
          workflow={workflow.data}
          onReload={() => void workflow.refetch().then(() => setSession((n) => n + 1))}
        />
      </ReactFlowProvider>
    </>
  );
}

const PALETTE = (Object.keys(STEP_META) as NodeType[]).filter((type) => !edit.isTrigger(type));
const NO_STATES: Record<string, StepState> = {};

function Builder({ workflow, onReload }: { workflow: WorkflowDetail; onReload: () => void }) {
  const { present: graph, commit, undo, redo, canUndo, canRedo } = useHistory(workflow.graph);
  const { state: saveState, flush } = useAutosave(workflow, graph);
  const [selection, setSelection] = useState<Selection>(null);
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState<{ runId: string; graph: WorkflowGraph } | null>(null);
  // Begitu susunannya berubah, hasil uji lama tidak berlaku lagi untuk kanvas.
  const testRun = useLiveRun(useRun(test?.runId ?? '').data);
  const run = test && test.graph === graph ? testRun : undefined;

  // Setelah menambah, merapikan, atau panel hasil terbuka, kanvas menyesuaikan diri supaya semua langkah terlihat.
  const { fitView } = useReactFlow();
  const [arranged, setArranged] = useState(0);
  const panelOpen = !!run;
  useEffect(() => {
    if (!arranged && !panelOpen) return;
    // Tunggu sebentar: React Flow baru mengetahui tinggi kanvas yang baru setelah tata letaknya selesai.
    const timer = setTimeout(() => void fitView({ ...FIT_VIEW, duration: 450 }), 60);
    return () => clearTimeout(timer);
  }, [arranged, panelOpen, fitView]);

  const add = (type: NodeType, where: edit.AddTarget) => {
    if (graph.nodes.length >= edit.MAX_STEPS) return toast.error(t('A workflow can have at most 40 steps'));
    const added = edit.addStep(graph, type, STEP_META[type].label, where);
    commit(added.graph);
    setSelection({ kind: 'step', id: added.id });
    if (!('at' in where)) setArranged((n) => n + 1);
  };

  /** Klik di palet: setelah langkah terpilih, atau setelah langkah terakhir. */
  const addAfterSelected = (type: NodeType) => {
    if (selection?.kind === 'edge') return add(type, { edgeId: selection.id });
    const last = graph.nodes.findLast((n) => !graph.edges.some((e) => e.source === n.id)) ?? graph.nodes[0];
    add(type, { after: selection?.id ?? last.id });
  };

  const remove = () => {
    if (!selection) return;
    if (selection.kind === 'edge') commit(edit.removeEdge(graph, selection.id));
    else {
      const step = graph.nodes.find((n) => n.id === selection.id);
      if (!step || edit.isTrigger(step.type)) return; // workflow selalu punya satu pemicu
      commit(edit.removeStep(graph, step.id));
    }
    setSelection(null);
  };

  /** Langkah yang belum lengkap dipilih, agar pengaturannya langsung terlihat. */
  const findIncomplete = () => {
    const problems = graph.nodes.map((n) => [n, edit.stepProblem(graph, n)] as const);
    const incomplete = problems.find(([, problem]) => problem === 'This step is not set up yet');
    if (!incomplete) return false;
    setSelection({ kind: 'step', id: incomplete[0].id });
    toast.error(t('This step is not set up yet'));
    return true;
  };

  const preparePublish = async () => {
    if (findIncomplete()) return null;
    const simulated = edit.simulatedAction(graph);
    if (simulated) {
      setSelection({ kind: 'step', id: simulated.id });
      toast.error(t('Choose a connection or address for every action before publishing'));
      return null;
    }
    return flush();
  };

  const startTest = async () => {
    if (findIncomplete()) return;
    try {
      await flush(); // server menjalankan versi yang tersimpan
      setTesting(true);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('input, textarea, select, [role="dialog"], [role="menu"]')) return;
      const key = e.key.toLowerCase();
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && key === 'z') (e.shiftKey ? redo : undo)();
      else if (ctrl && key === 'y') redo();
      else if (key === 'delete' || key === 'backspace') remove();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="flex flex-col gap-4 max-lg:hidden">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <Link
            to={`/workflows/${workflow.id}`}
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4" /> {t('Back to {name}', { name: workflow.name })}
          </Link>
          <div className="mt-1 flex items-center gap-3">
            <h1 className="truncate text-2xl font-bold tracking-tight">{workflow.name}</h1>
            <StatusBadge status={workflow.status} />
            <SaveStatus state={saveState} onRetry={() => void flush().catch(() => undefined)} />
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label={t('Undo')}
            title="Ctrl+Z"
            disabled={!canUndo}
            onClick={undo}
          >
            <Undo2 />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label={t('Redo')}
            title="Ctrl+Y"
            disabled={!canRedo}
            onClick={redo}
          >
            <Redo2 />
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              commit(edit.tidy(graph));
              setArranged((n) => n + 1);
            }}
          >
            <WandSparkles /> {t('Tidy up')}
          </Button>
          <Button variant="outline" onClick={() => void startTest()} disabled={saveState === 'conflict'}>
            <Play className="fill-current" /> {t('Test workflow')}
          </Button>
          <PublishControls
            workflow={{ ...workflow, trigger: triggerType(graph) }}
            changed={saveState !== 'saved'}
            prepare={preparePublish}
            disabled={saveState === 'conflict'}
          />
        </div>
      </div>

      {saveState === 'conflict' && (
        <div role="alert" className="flex items-center gap-4 rounded-2xl bg-danger-soft p-4 text-sm text-danger">
          <p className="flex-1">
            {t(
              'Someone else changed this workflow while you were editing. Load their version to continue; your latest edits will be lost.',
            )}
          </p>
          <Button variant="outline" onClick={onReload}>
            {t('Load their version')}
          </Button>
        </div>
      )}

      <div className="grid h-[calc(100vh-200px)] min-h-[560px] grid-cols-[208px_1fr_300px] overflow-hidden rounded-2xl border border-border/70 bg-card shadow-card">
        <section aria-label={t('Add a step')} className="overflow-y-auto border-r border-border p-3" data-lenis-prevent>
          <h2 className="px-1 text-sm font-bold tracking-tight">{t('Add a step')}</h2>
          <p className="mb-3 mt-1 px-1 text-xs text-muted-foreground">
            {t('Click to add after the selected step, or drag onto the canvas.')}
          </p>
          <div className="flex flex-col gap-2">
            {PALETTE.map((type) => (
              <button
                key={type}
                type="button"
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(DRAG_TYPE, type);
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                onClick={() => addAfterSelected(type)}
                className="flex cursor-grab items-center gap-2.5 rounded-xl border border-border bg-card p-1.5 text-left text-[13px] font-semibold leading-tight transition-[border-color,box-shadow,translate] duration-200 hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-card active:cursor-grabbing"
              >
                <StepIcon type={type} className="size-8" />
                {t(STEP_META[type].label)}
              </button>
            ))}
          </div>
        </section>

        <div className="flex min-w-0 flex-col bg-background">
          <div className="min-h-0 flex-1">
            <BuilderCanvas
              graph={graph}
              states={run ? canvasStates(run) : NO_STATES}
              selection={selection}
              onSelect={setSelection}
              onMove={(id, position) => {
                const from = graph.nodes.find((n) => n.id === id)?.position;
                if (from?.x !== position.x || from.y !== position.y) commit(edit.updateStep(graph, id, { position }));
              }}
              onConnect={(source, target, branch) => {
                const result = edit.connect(graph, source, target, branch);
                if ('problem' in result) toast.error(t(result.problem));
                else commit(result.graph);
              }}
              onDropStep={add}
            />
          </div>
          {run && <TestPanel run={run} onClose={() => setTest(null)} />}
        </div>

        <aside aria-label={t('Details')} className="overflow-y-auto border-l border-border p-4" data-lenis-prevent>
          <Inspector workflow={workflow} graph={graph} selection={selection} onChange={commit} onDelete={remove} />
        </aside>
      </div>

      <RunDialog
        workflow={{ ...workflow, graph, trigger: triggerType(graph) }}
        open={testing}
        onOpenChange={setTesting}
        onStarted={(started) => {
          setTesting(false);
          setTest({ runId: started.id, graph });
        }}
      />
    </div>
  );
}

const TRIGGER_NODES: Partial<Record<NodeType, TriggerType>> = {
  'trigger.webhook': 'WEBHOOK',
  'trigger.schedule': 'SCHEDULE',
};
const triggerType = (graph: WorkflowGraph) =>
  TRIGGER_NODES[graph.nodes.find((n) => edit.isTrigger(n.type))?.type ?? 'trigger.manual'] ?? 'MANUAL';

const SAVE_LABEL: Record<SaveState, TextKey> = {
  saved: 'Saved',
  saving: 'Saving...',
  error: 'Not saved',
  conflict: 'Not saved',
};

function SaveStatus({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  const Icon = state === 'saved' ? Check : state === 'saving' ? Loader2 : CloudOff;
  const failed = state === 'error' || state === 'conflict';
  return (
    <span
      role="status"
      data-save-state={state}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 text-[13px] font-medium',
        failed ? 'text-danger' : 'text-muted-foreground',
      )}
    >
      <Icon className={cn('size-4', state === 'saving' && 'animate-spin', state === 'saved' && 'text-action')} />
      {t(SAVE_LABEL[state])}
      {state === 'error' && (
        <button type="button" onClick={onRetry} className="font-semibold underline">
          {t('Try again')}
        </button>
      )}
    </span>
  );
}
