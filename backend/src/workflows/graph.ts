import type { TriggerType } from '../generated/prisma/enums.js';

/**
 * Bentuk graf workflow yang disimpan di kolom JSON Workflow.draftGraph.
 * - node = satu langkah (pemicu, AI, kondisi, atau aksi)
 * - edge = sambungan antar langkah; "branch" hanya diisi pada sambungan yang keluar dari kondisi
 */
export const TRIGGER_NODES = {
  'trigger.manual': 'MANUAL',
  'trigger.webhook': 'WEBHOOK',
  'trigger.schedule': 'SCHEDULE',
} as const satisfies Record<string, TriggerType>;

export type TriggerNodeType = keyof typeof TRIGGER_NODES;
export type NodeType =
  | TriggerNodeType
  | 'ai.classify'
  | 'ai.extract'
  | 'ai.summarize'
  | 'logic.condition'
  | 'action.http'
  | 'action.discord'
  | 'action.telegram'
  | 'action.notify';

export interface WorkflowNode {
  id: string;
  type: NodeType;
  name: string;
  config: Record<string, string>;
  position: { x: number; y: number };
}

export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  branch?: 'yes' | 'no';
}

export interface WorkflowGraph {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

const isTrigger = (type: NodeType): type is TriggerNodeType => type in TRIGGER_NODES;

/** Jenis pemicu graf. Setiap workflow harus punya tepat satu pemicu. */
export function triggerOf(graph: WorkflowGraph): TriggerType {
  const triggers = graph.nodes.flatMap((n) => (isTrigger(n.type) ? [TRIGGER_NODES[n.type]] : []));
  if (triggers.length !== 1) throw new Error(`Expected exactly one trigger, found ${triggers.length}`);
  return triggers[0];
}

/**
 * Jenis langkah menurut urutan alurnya (BFS dari pemicu), untuk deretan ikon di daftar workflow.
 * Pada percabangan, cabang "yes" didahulukan.
 */
export function stepTypes(graph: WorkflowGraph): NodeType[] {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const start = graph.nodes.find((n) => isTrigger(n.type));
  if (!start) return [];

  const seen = new Set([start.id]);
  const queue = [start.id];
  const result: NodeType[] = [];
  while (queue.length) {
    const id = queue.shift()!;
    result.push(byId.get(id)!.type);
    const next = graph.edges
      .filter((e) => e.source === id)
      .sort((a, b) => Number(b.branch === 'yes') - Number(a.branch === 'yes'));
    for (const { target } of next) {
      if (seen.has(target) || !byId.has(target)) continue;
      seen.add(target);
      queue.push(target);
    }
  }
  return result;
}
