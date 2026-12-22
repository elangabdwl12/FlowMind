import { useMemo, useState } from 'react';
import { Background, Controls, ReactFlow, useReactFlow, type NodeTypes } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { flowEdges } from '@/features/workflows/flow-edges';
import { NODE_SIZE, STEP_META, stepName } from '@/features/workflows/step-meta';
import { StepNodeView, type StepNode, type StepState } from '@/features/workflows/step-node';
import { t, useLang } from '@/lib/i18n';
import type { NodeType, WorkflowEdge, WorkflowGraph } from '@/lib/types';
import { DRAG_TYPE, FIT_VIEW } from './canvas-config';
import { stepProblem, type AddTarget } from './edit-graph';

const nodeTypes: NodeTypes = { step: StepNodeView };

type Point = { x: number; y: number };
export type Selection = { kind: 'step' | 'edge'; id: string } | null;

/** Sambungan yang garisnya paling dekat dengan titik jatuh, agar langkah bisa diselipkan di tengahnya. */
function edgeNear({ nodes, edges }: WorkflowGraph, point: Point) {
  const position = new Map(nodes.map((n) => [n.id, n.position]));
  const distance = ({ source, target }: WorkflowEdge) => {
    const a = position.get(source)!;
    const b = position.get(target)!;
    const middle = { x: (a.x + b.x + NODE_SIZE.width) / 2, y: (a.y + b.y + NODE_SIZE.height) / 2 };
    return Math.hypot(middle.x - point.x, middle.y - point.y);
  };
  return edges.find((e) => distance(e) < 60);
}

/** Kanvas yang bisa diedit. Harus berada di dalam ReactFlowProvider. */
export function BuilderCanvas({
  graph,
  states,
  selection,
  onSelect,
  onMove,
  onConnect,
  onDropStep,
}: {
  graph: WorkflowGraph;
  states: Record<string, StepState>;
  selection: Selection;
  onSelect: (selection: Selection) => void;
  onMove: (id: string, position: Point) => void;
  onConnect: (source: string, target: string, branch?: 'yes' | 'no') => void;
  onDropStep: (type: NodeType, where: AddTarget) => void;
}) {
  const lang = useLang();
  const { screenToFlowPosition } = useReactFlow();
  // Selama digeser, posisi hanya berubah di layar; satu geseran menjadi satu langkah urungkan.
  const [dragging, setDragging] = useState<{ id: string; position: Point } | null>(null);

  const nodes = useMemo<StepNode[]>(
    () =>
      graph.nodes.map((step) => ({
        id: step.id,
        type: 'step',
        position: dragging?.id === step.id ? dragging.position : step.position,
        ...NODE_SIZE,
        measured: NODE_SIZE,
        selected: selection?.id === step.id,
        ariaLabel: `${stepName(step.name)}, ${t(STEP_META[step.type].label)}`,
        data: { step, order: 0, state: states[step.id], lang, editable: true, problem: stepProblem(graph, step) },
      })),
    [graph, dragging, states, selection, lang],
  );
  const edges = useMemo(
    () =>
      flowEdges(graph, states, lang).map((e, i) => ({
        ...e,
        sourceHandle: graph.edges[i].branch,
        selected: selection?.id === e.id,
      })),
    [graph, states, selection, lang],
  );

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      aria-label={t('Workflow canvas')}
      onNodesChange={(changes) => {
        for (const c of changes) {
          if (c.type === 'select' && c.selected) onSelect({ kind: 'step', id: c.id });
          if (c.type === 'position' && c.position) {
            if (c.dragging) setDragging({ id: c.id, position: c.position });
            else {
              setDragging(null);
              onMove(c.id, c.position);
            }
          }
        }
      }}
      onEdgesChange={(changes) => {
        for (const c of changes) if (c.type === 'select' && c.selected) onSelect({ kind: 'edge', id: c.id });
      }}
      onPaneClick={() => onSelect(null)}
      onConnect={({ source, target, sourceHandle }) =>
        onConnect(source, target, (sourceHandle as 'yes' | 'no' | null) ?? undefined)
      }
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={(e) => {
        const type = e.dataTransfer.getData(DRAG_TYPE) as NodeType | '';
        if (!type) return;
        e.preventDefault();
        const point = screenToFlowPosition({ x: e.clientX, y: e.clientY });
        const edge = edgeNear(graph, point);
        const at = { x: point.x - NODE_SIZE.width / 2, y: point.y - NODE_SIZE.height / 2 };
        onDropStep(type, edge ? { edgeId: edge.id } : { at });
      }}
      deleteKeyCode={null} // ditangani di BuilderPage agar masuk riwayat urungkan
      multiSelectionKeyCode={null}
      selectionKeyCode={null}
      connectionRadius={48}
      snapToGrid
      snapGrid={[10, 10]}
      minZoom={0.3}
      maxZoom={1.5}
      fitView
      fitViewOptions={FIT_VIEW}
    >
      <Background gap={24} size={2} />
      <Controls showInteractive={false} />
    </ReactFlow>
  );
}
