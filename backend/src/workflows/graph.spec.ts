import { stepTypes, triggerOf, type WorkflowGraph } from './graph.js';
import { BLANK_GRAPH, TEMPLATES } from './templates.js';

describe('triggerOf', () => {
  it('membaca jenis pemicu dari graf', () => {
    expect(triggerOf(BLANK_GRAPH)).toBe('MANUAL');
  });

  it('menolak graf tanpa pemicu atau dengan dua pemicu', () => {
    expect(() => triggerOf({ nodes: [], edges: [] })).toThrow('exactly one trigger');
    const twice = { nodes: [...BLANK_GRAPH.nodes, ...BLANK_GRAPH.nodes], edges: [] };
    expect(() => triggerOf(twice)).toThrow('found 2');
  });
});

describe('stepTypes', () => {
  it('mengurutkan langkah mengikuti alur, cabang yes lebih dulu', () => {
    const { graph } = TEMPLATES.find((t) => t.key === 'sort-contact-messages')!;
    const reversed: WorkflowGraph = { nodes: [...graph.nodes].reverse(), edges: [...graph.edges].reverse() };
    expect(stepTypes(reversed)).toEqual([
      'trigger.webhook',
      'ai.classify',
      'logic.condition',
      'action.discord',
      'action.notify',
    ]);
  });

  it('tetap berhenti jika graf berisi lingkaran', () => {
    const loop: WorkflowGraph = {
      nodes: BLANK_GRAPH.nodes,
      edges: [{ id: 'x', source: 'trigger', target: 'trigger' }],
    };
    expect(stepTypes(loop)).toEqual(['trigger.manual']);
  });
});

describe('template bawaan', () => {
  it.each(TEMPLATES.map((t) => [t.key, t.graph] as const))('%s: semua langkah terhubung ke pemicu', (_key, graph) => {
    expect(() => triggerOf(graph)).not.toThrow();
    expect(stepTypes(graph)).toHaveLength(graph.nodes.length);
  });
});
