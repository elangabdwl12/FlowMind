import type { NodeType, WorkflowEdge, WorkflowGraph } from './graph.js';
import { BLANK_GRAPH, TEMPLATES } from './templates.js';
import { graphProblem } from './validate-graph.js';

const node = (id: string, type: NodeType) => ({ id, type, name: id, config: {}, position: { x: 0, y: 0 } });
const edge = (source: string, target: string, branch?: 'yes' | 'no'): WorkflowEdge => ({
  id: `${source}-${target}`,
  source,
  target,
  branch,
});
const nodes = [node('t', 'trigger.manual'), node('a', 'action.notify'), node('c', 'logic.condition')];
const problem = (edges: WorkflowEdge[], extra: WorkflowGraph['nodes'] = []) =>
  graphProblem({ nodes: [...nodes, ...extra], edges });

describe('graphProblem', () => {
  it('menerima workflow kosong dan semua template', () => {
    for (const graph of [BLANK_GRAPH, ...TEMPLATES.map((t) => t.graph)]) expect(graphProblem(graph)).toBeNull();
  });

  it.each([
    ['lingkaran', problem([edge('t', 'a'), edge('a', 'c'), edge('c', 'a', 'yes')]), 'The steps form a loop'],
    ['dua pemicu', problem([], [node('t2', 'trigger.webhook')]), 'A workflow needs exactly one trigger'],
    ['id kembar', problem([], [node('a', 'action.http')]), 'Two steps have the same id'],
    ['tujuan hilang', problem([edge('t', 'x')]), 'A connection points to a step that does not exist'],
    ['masuk ke pemicu', problem([edge('a', 't')]), 'Nothing can run before the trigger'],
    ['cabang paralel', problem([edge('t', 'a'), edge('t', 'c')]), 'A step can only lead to one next step'],
    ['kondisi tanpa cabang', problem([edge('c', 'a')]), 'Only conditions can have Yes and No branches'],
  ])('menolak %s', (_name, actual, expected) => expect(actual).toBe(expected));
});
