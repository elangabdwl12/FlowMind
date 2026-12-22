import { sortMessages } from '@/test/utils';
import { setLang } from '@/lib/i18n';
import { walkPath } from './path';
import { stepName } from './step-meta';

describe('walkPath', () => {
  it('mengikuti cabang yang dipilih', () => {
    const ids = (branch: 'yes' | 'no') => walkPath(sortMessages.graph, branch).map((p) => p.nodeId);
    expect(ids('yes')).toEqual(['trigger', 'urgent', 'alert']);
    expect(ids('no')).toEqual(['trigger', 'urgent', 'inbox']);
  });

  it('berhenti pada graf yang melingkar atau kosong', () => {
    const [trigger] = sortMessages.graph.nodes;
    const loop = { nodes: [trigger], edges: [{ id: 'x', source: 'trigger', target: 'trigger' }] };
    expect(walkPath(loop, 'yes')).toHaveLength(1);
    expect(walkPath({ nodes: [], edges: [] }, 'yes')).toEqual([]);
  });
});

describe('stepName', () => {
  afterEach(() => setLang('en'));

  it('nama bawaan mengikuti bahasa, nama buatan pengguna tidak diubah', () => {
    setLang('id');
    expect(stepName('Alert the team')).toBe('Beri tahu tim');
    expect(stepName('AI classify')).not.toBe('AI classify');
    expect(stepName('Runs')).toBe('Runs'); // teks antarmuka lain bukan nama bawaan
  });
});
