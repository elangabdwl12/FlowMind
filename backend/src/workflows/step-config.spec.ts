import type { NodeType, WorkflowGraph } from './graph.js';
import { setupProblem, withKnownConfig } from './step-config.js';
import { TEMPLATES } from './templates.js';

const node = (id: string, type: NodeType, config: Record<string, string> = {}) => ({
  id,
  type,
  name: id,
  config,
  position: { x: 1.6, y: 0 },
});
const graph = (config: Record<string, string>, connected = true): WorkflowGraph => ({
  nodes: [node('t', 'trigger.manual'), node('c', 'logic.condition', config)],
  edges: connected ? [{ id: 'e', source: 't', target: 'c' }] : [],
});

describe('withKnownConfig', () => {
  it('membuang pengaturan yang tidak dikenal dan membulatkan posisi', () => {
    const [, saved] = withKnownConfig(graph({ field: 'urgency', apiKey: 'rahasia' })).nodes;
    expect(saved).toMatchObject({ config: { field: 'urgency' }, position: { x: 2, y: 0 } });
    expect(saved.config).not.toHaveProperty('apiKey');
  });

  it('menolak nilai yang bukan teks atau terlalu panjang', () => {
    expect(() => withKnownConfig(graph({ field: 5 as unknown as string }))).toThrow('not text');
    expect(() => withKnownConfig(graph({ operator: 'x'.repeat(21) }))).toThrow('too long');
  });
});

describe('setupProblem', () => {
  it('semua template siap dijalankan', () => {
    for (const t of TEMPLATES) expect(setupProblem(t.graph)).toBeNull();
  });

  it('hanya langkah yang tersambung yang wajib lengkap', () => {
    expect(setupProblem(graph({ field: 'urgency', operator: 'equals', value: ' ' }))).toContain('not set up');
    expect(setupProblem(graph({}, false))).toBeNull();
  });
});
