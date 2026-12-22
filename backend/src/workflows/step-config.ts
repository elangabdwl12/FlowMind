import { BadRequestException } from '@nestjs/common';
import type { NodeType, WorkflowGraph } from './graph.js';

interface ConfigSpec {
  /** Pengaturan yang dikenal beserta panjang maksimalnya. */
  keys: Record<string, number>;
  /** Harus terisi sebelum workflow boleh dijalankan. Draf boleh disimpan tanpa ini. */
  required?: string[];
  /** Harus terisi sebelum diterbitkan. Tanpa ini langkahnya hanya disimulasikan saat diuji. */
  toPublish?: string[];
}

const TEXT = 1000;
const SHORT = 200;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const MESSAGE_STEP: ConfigSpec = {
  keys: { connection: 40, message: TEXT },
  required: ['message'],
  toPublish: ['connection'],
};

/** Pengaturan setiap jenis langkah. Pasangannya di frontend: features/builder/step-fields.ts. */
export const STEP_CONFIG: Record<NodeType, ConfigSpec> = {
  'trigger.manual': { keys: {} },
  'trigger.webhook': { keys: { fields: SHORT } },
  'trigger.schedule': { keys: { time: 5 }, required: ['time'] },
  'ai.classify': { keys: { connection: 40, instructions: TEXT, output: SHORT } },
  'ai.extract': { keys: { connection: 40, instructions: TEXT, output: SHORT }, required: ['output'] },
  'ai.summarize': { keys: { connection: 40, instructions: TEXT } },
  'logic.condition': { keys: { field: SHORT, operator: 20, value: SHORT }, required: ['field', 'operator', 'value'] },
  'action.http': { keys: { method: 6, url: TEXT, connection: 40 }, required: ['method'], toPublish: ['url'] },
  'action.discord': MESSAGE_STEP,
  'action.telegram': MESSAGE_STEP,
  'action.notify': { keys: {} },
};

export const NODE_TYPES = Object.keys(STEP_CONFIG) as NodeType[];

/** Salin graf dengan pengaturan yang dikenal saja, jadi data asing tidak pernah masuk database. */
export function withKnownConfig({ nodes, edges }: WorkflowGraph): WorkflowGraph {
  return {
    nodes: nodes.map(({ id, type, name, config, position: { x, y } }) => {
      const known: Record<string, string> = {};
      for (const [key, max] of Object.entries(STEP_CONFIG[type].keys)) {
        if (!Object.hasOwn(config, key)) continue;
        const value: unknown = config[key];
        if (typeof value !== 'string' || value.length > max) {
          throw new BadRequestException('A step setting is too long or not text');
        }
        known[key] = value;
      }
      return { id, type, name, config: known, position: { x: Math.round(x), y: Math.round(y) } };
    }),
    edges: edges.map(({ id, source, target, branch }) => ({ id, source, target, ...(branch && { branch }) })),
  };
}

/** Langkah yang tersambung ke pemicu tetapi belum diatur lengkap. Langkah yang lepas tidak akan berjalan. */
export function setupProblem(graph: WorkflowGraph): string | null {
  const badTime = graph.nodes.some((n) => n.type === 'trigger.schedule' && !TIME.test(n.config.time ?? ''));
  return badTime || missing(graph, 'required') ? 'A step is not set up yet. Open the builder to finish it' : null;
}

/** Syarat tambahan untuk menerbitkan: tidak ada langkah aksi yang masih disimulasikan. */
export function publishProblem(graph: WorkflowGraph): string | null {
  return missing(graph, 'toPublish') ? 'Choose a connection or address for every action before publishing' : null;
}

function missing({ nodes, edges }: WorkflowGraph, rule: 'required' | 'toPublish') {
  const reachable = new Set(nodes.filter((n) => n.type.startsWith('trigger.')).map((n) => n.id));
  // Set yang bertambah saat dilalui ikut dikunjungi, jadi ini menelusuri seluruh jalur.
  for (const id of reachable) for (const e of edges) if (e.source === id) reachable.add(e.target);
  return nodes.some(
    ({ id, type, config }) => reachable.has(id) && STEP_CONFIG[type][rule]?.some((key) => !config[key]?.trim()),
  );
}
