import { useMemo } from 'react';
import { Background, Controls, ReactFlow, type NodeTypes } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { t, useLang } from '@/lib/i18n';
import type { WorkflowGraph } from '@/lib/types';
import { flowEdges } from './flow-edges';
import { NODE_SIZE, STEP_META, stepName } from './step-meta';
import { StepNodeView, type StepNode, type StepState } from './step-node';

const nodeTypes: NodeTypes = { step: StepNodeView };

/** Kanvas baca-saja dengan React Flow. Mengubah susunan langkah dikerjakan di Builder. */
export function FlowCanvas({
  graph,
  states,
  selectedId,
  onSelect,
}: {
  graph: WorkflowGraph;
  states: Record<string, StepState>;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const lang = useLang(); // langkah di kanvas dimemo, jadi dihitung ulang saat bahasa berganti
  const nodes = useMemo<StepNode[]>(
    () =>
      graph.nodes.map((step, order) => ({
        id: step.id,
        type: 'step',
        position: step.position,
        ...NODE_SIZE,
        selected: step.id === selectedId,
        ariaLabel: `${stepName(step.name)}, ${t(STEP_META[step.type].label)}`,
        data: { step, order, state: states[step.id], lang },
      })),
    [graph.nodes, states, selectedId, lang],
  );
  // lang ikut menentukan label Ya/Tidak.
  const edges = useMemo(() => flowEdges(graph, states, lang), [graph, states, lang]);

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      onNodeClick={(_event, node) => onSelect(node.id)}
      onPaneClick={() => onSelect(null)}
      // Memilih node dengan keyboard (Enter/Spasi) dikirim React Flow lewat onNodesChange, bukan onNodeClick.
      onNodesChange={(changes) => {
        for (const c of changes) if (c.type === 'select' && c.selected) onSelect(c.id);
      }}
      nodesDraggable={false}
      nodesConnectable={false}
      edgesFocusable={false}
      deleteKeyCode={null}
      // Roda mouse tetap menggulir halaman; zoom lewat tombol atau cubit.
      zoomOnScroll={false}
      preventScrolling={false}
      minZoom={0.4}
      maxZoom={1.5}
      fitView
      fitViewOptions={{ padding: 0.15, maxZoom: 1 }}
    >
      <Background gap={24} size={2} />
      <Controls showInteractive={false} />
    </ReactFlow>
  );
}
