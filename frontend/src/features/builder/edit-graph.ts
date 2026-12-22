import type { TextKey } from '@/lib/i18n';
import type { NodeType, WorkflowEdge, WorkflowGraph, WorkflowNode } from '@/lib/types';
import { STEP_FIELDS } from './step-fields';

/**
 * Semua perubahan susunan langkah sebagai fungsi murni: graf lama masuk, graf baru keluar.
 * Karena graf lama tidak pernah diubah, urungkan cukup kembali ke graf sebelumnya.
 */
export const ROW = 140;
export const COLUMN = 280;
export const MAX_STEPS = 40;

type Branch = WorkflowEdge['branch'];
type Point = WorkflowNode['position'];

const newId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
const isCondition = (type: NodeType) => type === 'logic.condition';
export const isTrigger = (type: NodeType) => type.startsWith('trigger.');

/** Semua langkah yang bisa dicapai dari satu langkah, termasuk dirinya. */
function reach({ edges }: WorkflowGraph, id: string, direction: 'down' | 'up' = 'down') {
  const [from, to] = direction === 'down' ? (['source', 'target'] as const) : (['target', 'source'] as const);
  const seen = new Set([id]);
  for (const current of seen) for (const e of edges) if (e[from] === current) seen.add(e[to]);
  return seen;
}

function link(edges: WorkflowEdge[], source: string, target: string, branch?: Branch): WorkflowEdge[] {
  return [
    ...edges.filter((e) => e.source !== source || e.branch !== branch), // satu jalan keluar per cabang
    { id: newId('edge'), source, target, ...(branch && { branch }) },
  ];
}

/** Geser ke bawah sampai tidak menimpa langkah lain. */
function freeSpot(nodes: WorkflowNode[], spot: Point): Point {
  const taken = nodes.some((n) => Math.abs(n.position.x - spot.x) < 240 && Math.abs(n.position.y - spot.y) < 90);
  return taken ? freeSpot(nodes, { x: spot.x, y: spot.y + ROW }) : spot;
}

export type AddTarget = { after: string } | { edgeId: string } | { at: Point };

/** Tambah langkah: setelah langkah lain, di tengah sambungan, atau lepas di satu titik. */
export function addStep(graph: WorkflowGraph, type: NodeType, name: string, where: AddTarget) {
  const id = newId('step');
  const step = (position: Point): WorkflowNode => ({ id, type, name, config: { ...DEFAULTS[type] }, position });

  if ('at' in where) {
    return { id, graph: { ...graph, nodes: [...graph.nodes, step(freeSpot(graph.nodes, where.at))] } };
  }

  const edge = 'edgeId' in where ? graph.edges.find((e) => e.id === where.edgeId) : exitToExtend(graph, where.after);
  if (edge) return { id, graph: splice(graph, edge, step) };

  const source = graph.nodes.find((n) => 'after' in where && n.id === where.after);
  if (!source) return { id, graph };
  const branch = isCondition(source.type) ? freeBranch(graph, source.id) : undefined;
  const shift = branch ? (branch === 'yes' ? -COLUMN / 2 : COLUMN / 2) : 0;
  const position = { x: source.position.x + shift, y: source.position.y + ROW };
  return {
    id,
    graph: {
      nodes: [...graph.nodes, step(freeSpot(graph.nodes, position))],
      edges: link(graph.edges, source.id, id, branch),
    },
  };
}

const freeBranch = ({ edges }: WorkflowGraph, id: string) =>
  (['yes', 'no'] as const).find((b) => !edges.some((e) => e.source === id && e.branch === b));

/** Sambungan yang harus disisipi agar langkah baru berada tepat setelah id, jika jalan keluarnya sudah penuh. */
function exitToExtend(graph: WorkflowGraph, id: string) {
  const node = graph.nodes.find((n) => n.id === id);
  if (node && isCondition(node.type) && freeBranch(graph, id)) return undefined;
  return graph.edges.find((e) => e.source === id);
}

function splice(graph: WorkflowGraph, edge: WorkflowEdge, step: (at: Point) => WorkflowNode): WorkflowGraph {
  const below = reach(graph, edge.target);
  const target = graph.nodes.find((n) => n.id === edge.target)!;
  const added = step(target.position);
  const edges = link(graph.edges, edge.source, added.id, edge.branch);
  return {
    nodes: [
      ...graph.nodes.map((n) => (below.has(n.id) ? { ...n, position: { x: n.position.x, y: n.position.y + ROW } } : n)),
      added,
    ],
    edges: link(edges, added.id, edge.target, isCondition(added.type) ? 'yes' : undefined),
  };
}

/** Sambungkan dua langkah. Mengembalikan alasan jika tidak boleh. */
export function connect(
  graph: WorkflowGraph,
  source: string,
  target: string,
  branch?: Branch,
): { graph: WorkflowGraph } | { problem: TextKey } {
  if (source === target) return { problem: 'A step cannot lead to itself' };
  if (reach(graph, target).has(source)) return { problem: 'That would make a loop' };
  return { graph: { ...graph, edges: link(graph.edges, source, target, branch) } };
}

/** Hapus langkah, lalu sambungkan langkah sebelum dan sesudahnya jika jalan keluarnya hanya satu. */
export function removeStep({ nodes, edges }: WorkflowGraph, id: string): WorkflowGraph {
  const exits = edges.filter((e) => e.source === id);
  const next = exits.length === 1 ? exits[0].target : undefined;
  return {
    nodes: nodes.filter((n) => n.id !== id),
    edges: edges.flatMap((e) => {
      if (e.source === id) return [];
      if (e.target !== id) return [e];
      return next ? [{ ...e, target: next }] : [];
    }),
  };
}

export const removeEdge = (graph: WorkflowGraph, id: string): WorkflowGraph => ({
  ...graph,
  edges: graph.edges.filter((e) => e.id !== id),
});

export const updateStep = (graph: WorkflowGraph, id: string, patch: Partial<WorkflowNode>): WorkflowGraph => ({
  ...graph,
  nodes: graph.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
});

/**
 * Susun ulang posisi: baris menurut jarak terjauh dari pemicu (langkah selalu di bawah semua pendahulunya),
 * kolom menurut cabang, dengan induk di tengah anak-anaknya. Langkah yang lepas ditaruh di kanan.
 */
export function tidy(graph: WorkflowGraph): WorkflowGraph {
  const { nodes, edges } = graph;
  const start = nodes.find((n) => isTrigger(n.type));
  if (!start) return graph;
  const row = new Map<string, number>();
  const settle = (id: string, depth: number) => {
    if ((row.get(id) ?? -1) >= depth) return;
    row.set(id, depth);
    for (const e of edges) if (e.source === id) settle(e.target, depth + 1);
  };
  settle(start.id, 0);

  const column = new Map<string, number>();
  let nextColumn = 0;
  const place = (id: string): number => {
    column.set(id, 0); // tandai dulu agar langkah yang dituju dua cabang hanya ditempatkan sekali
    const children = edges
      .filter((e) => e.source === id)
      .sort((a, b) => Number(b.branch === 'yes') - Number(a.branch === 'yes'))
      .filter((e) => !column.has(e.target))
      .map((e) => place(e.target));
    const x = children.length ? (children[0] + children[children.length - 1]) / 2 : nextColumn++;
    column.set(id, x);
    return x;
  };
  place(start.id);

  let loose = 0;
  return {
    ...graph,
    nodes: nodes.map((n) => ({
      ...n,
      position: row.has(n.id)
        ? { x: column.get(n.id)! * COLUMN, y: row.get(n.id)! * ROW }
        : { x: nextColumn * COLUMN, y: loose++ * ROW },
    })),
  };
}

/** Alasan satu langkah belum bisa berjalan, untuk tanda di kanvas. */
export function stepProblem(graph: WorkflowGraph, step: WorkflowNode): TextKey | undefined {
  const start = graph.nodes.find((n) => isTrigger(n.type));
  if (start && !reach(graph, start.id).has(step.id)) return 'This step is not connected, so it will not run';
  const incomplete = STEP_FIELDS[step.type].some((f) => f.required && !step.config[f.key]?.trim());
  return incomplete ? 'This step is not set up yet' : undefined;
}

/** Langkah aksi pertama yang masih simulasi, sehingga workflow belum bisa diterbitkan. */
export const simulatedAction = (graph: WorkflowGraph) => {
  const start = graph.nodes.find((n) => isTrigger(n.type));
  const running = start ? reach(graph, start.id) : new Set<string>();
  return graph.nodes.find((n) => running.has(n.id) && isSimulatedAction(n));
};

export const isSimulatedAction = ({ type, config }: WorkflowNode) =>
  STEP_FIELDS[type].some((f) => f.toPublish && !config[f.key]?.trim());

export const isSimulatedAi = ({ type, config }: WorkflowNode) => type.startsWith('ai.') && !config.connection;

export const splitNames = (list = '') =>
  list
    .split(',')
    .map((f) => f.trim())
    .filter(Boolean);

/** Nama data yang tersedia untuk satu langkah: hasil semua langkah sebelumnya. */
export function availableFields(graph: WorkflowGraph, id: string): string[] {
  const before = reach(graph, id, 'up');
  before.delete(id);
  return [...new Set(graph.nodes.filter((n) => before.has(n.id)).flatMap(outputsOf))];
}

function outputsOf({ type, config }: WorkflowNode): string[] {
  switch (type) {
    case 'trigger.manual':
      return ['message'];
    case 'trigger.webhook':
      return ['message', ...splitNames(config.fields)];
    case 'ai.classify':
      return ['summary', 'category', 'urgency'];
    case 'ai.extract':
      return splitNames(config.output);
    case 'ai.summarize':
      return ['summary'];
    case 'action.http':
      return config.method === 'GET' ? ['status', 'message'] : ['status'];
    default:
      return [];
  }
}

const DEFAULTS: Partial<Record<NodeType, Record<string, string>>> = {
  'trigger.schedule': { time: '08:00' },
  'ai.extract': { output: 'company, phone, orderNumber' },
  'logic.condition': { operator: 'equals' },
  'action.http': { method: 'GET' },
  'action.discord': { message: '{{message}}' },
  'action.telegram': { message: '{{message}}' },
};

/** Ganti jenis pemicu tanpa memutus sambungannya. */
export const changeTrigger = (graph: WorkflowGraph, id: string, type: NodeType, name: string) =>
  updateStep(graph, id, { type, name, config: { ...DEFAULTS[type] } });
