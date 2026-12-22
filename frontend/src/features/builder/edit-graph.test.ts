import type { NodeType, WorkflowGraph } from '@/lib/types';
import { addStep, availableFields, connect, removeStep, stepProblem, tidy, updateStep } from './edit-graph';
import { historyReducer } from './use-history';

const node = (id: string, type: NodeType, y: number, config = {}) => ({
  id,
  type,
  name: id,
  config,
  position: { x: 0, y },
});
/** start -> check (Ya: alert) */
const graph: WorkflowGraph = {
  nodes: [
    node('start', 'trigger.manual', 0),
    node('check', 'logic.condition', 140, { field: 'message', operator: 'contains', value: 'help' }),
    node('alert', 'action.discord', 280, { message: 'Hi' }),
  ],
  edges: [
    { id: 'e1', source: 'start', target: 'check' },
    { id: 'e2', source: 'check', target: 'alert', branch: 'yes' },
  ],
};
const links = (g: WorkflowGraph) => g.edges.map((e) => [e.source, e.target, e.branch].filter(Boolean).join(' '));

describe('menambah langkah', () => {
  it('di tengah jalur menyisip dan menggeser langkah di bawahnya', () => {
    const { graph: next, id } = addStep(graph, 'ai.classify', 'Classify', { after: 'start' });
    expect(links(next)).toEqual(expect.arrayContaining([`start ${id}`, `${id} check`, 'check alert yes']));
    expect(next.nodes.find((n) => n.id === 'alert')?.position.y).toBe(420);
    expect(graph.nodes).toHaveLength(3); // graf lama tidak berubah
  });

  it('setelah kondisi mengisi cabang yang masih kosong', () => {
    const { graph: next, id } = addStep(graph, 'action.notify', 'Notify', { after: 'check' });
    expect(links(next)).toContain(`check ${id} no`);
  });

  it('kondisi yang disisipkan meneruskan jalur lama lewat Ya', () => {
    const { graph: next, id } = addStep(graph, 'logic.condition', 'If', { edgeId: 'e1' });
    expect(links(next)).toContain(`${id} check yes`);
  });
});

describe('menyambungkan dan menghapus', () => {
  it('menolak lingkaran dan sambungan ke diri sendiri', () => {
    expect(connect(graph, 'alert', 'check')).toEqual({ problem: 'That would make a loop' });
    expect(connect(graph, 'alert', 'alert')).toHaveProperty('problem');
  });

  it('sambungan baru mengganti jalan keluar yang lama', () => {
    const result = connect(graph, 'start', 'alert');
    expect('graph' in result && links(result.graph)).toEqual(['check alert yes', 'start alert']);
  });

  it('menghapus langkah menyambungkan kembali sebelum dan sesudahnya', () => {
    expect(links(removeStep(graph, 'check'))).toEqual(['start alert']);
  });
});

describe('masalah, data, dan kerapian', () => {
  it('menandai langkah yang lepas atau belum diatur', () => {
    const loose = { ...graph, edges: [] };
    expect(stepProblem(loose, loose.nodes[2])).toBe('This step is not connected, so it will not run');
    const empty = updateStep(graph, 'alert', { config: { message: ' ' } });
    expect(stepProblem(empty, empty.nodes[2])).toBe('This step is not set up yet');
    expect(stepProblem(graph, graph.nodes[2])).toBeUndefined();
  });

  it('pilihan data hanya berasal dari langkah sebelumnya', () => {
    const { graph: next, id } = addStep(graph, 'ai.extract', 'Extract', { after: 'start' });
    expect(availableFields(next, 'check')).toEqual(['message', 'company', 'phone', 'orderNumber']);
    expect(availableFields(next, id)).toEqual(['message']);
  });

  it('merapikan menaruh cabang berdampingan tanpa bertumpuk', () => {
    const { graph: next } = addStep(graph, 'action.notify', 'Notify', { after: 'check' });
    const spots = tidy(next).nodes.map((n) => `${n.position.x},${n.position.y}`);
    expect(spots).toEqual(['140,0', '140,140', '0,280', '280,280']);
  });
});

it('riwayat: mengetik berurutan dihitung satu langkah, dan bisa diulangi', () => {
  const type = (state: Parameters<typeof historyReducer<string>>[0], next: string, key?: string) =>
    historyReducer(state, { type: 'commit', next, key });
  let state = type({ past: [], present: '', future: [] }, 'move');
  state = type(type(state, 'move h', 'value'), 'move hi', 'value');
  const undone = historyReducer(state, { type: 'undo' });
  expect(undone.present).toBe('move');
  expect(historyReducer(undone, { type: 'redo' }).present).toBe('move hi');
  expect(historyReducer(historyReducer(undone, { type: 'undo' }), { type: 'undo' }).present).toBe('');
});
