import type { NodeType } from '../../workflows/graph.js';
import { evaluate } from './condition.js';
import { classify, extract } from './simulated.js';
import type { StepContext } from './step.js';

describe('evaluate', () => {
  it.each([
    ['equals', 'HIGH ', true],
    ['not_equals', 'low', true],
    ['contains', 'ig', true],
    ['equals', 'low', false],
  ])('%s "%s" → %s', (operator, value, expected) =>
    expect(evaluate({ field: 'urgency', operator, value }, { urgency: 'high' })).toBe(expected),
  );

  it('membandingkan angka sebagai angka', () => {
    expect(evaluate({ field: 'n', operator: 'greater_than', value: '9' }, { n: 10 })).toBe(true);
  });

  it('menolak operator atau field yang tidak dikenal', () => {
    expect(() => evaluate({ field: 'a', operator: 'constructor', value: '' }, { a: 1 })).toThrow('not set up');
    expect(() => evaluate({ field: 'toString', operator: 'equals', value: '' }, {})).toThrow('was not found');
  });
});

describe('Langkah simulasi', () => {
  const ctx = (message: string, over: Partial<StepContext['run']> = {}, attempt = 1): StepContext => ({
    node: {
      id: 'a',
      type: 'ai.classify' satisfies NodeType,
      name: 'a',
      config: { output: 'company, phone, orderNumber' },
      position: { x: 0, y: 0 },
    },
    data: { message },
    attempt,
    run: { id: 'r', workspaceId: 'w', workflowName: 'W', testFailure: null, ...over },
  });

  it('mengenali pesan mendesak dalam bahasa Inggris dan Indonesia', async () => {
    for (const message of ['My order has not arrived!', 'Pesanan saya belum sampai.']) {
      expect((await classify.execute(ctx(message))).output).toMatchObject({ category: 'complaint', urgency: 'high' });
    }
    expect((await classify.execute(ctx('What are your opening hours?'))).output).toMatchObject({ urgency: 'low' });
  });

  it('mengambil data dari teks', async () => {
    const { output } = await extract.execute(ctx('Order A-1042 from Blue Coffee, call +62 812 3456 7890'));
    expect(output).toEqual({ company: 'Blue Coffee', phone: '+62 812 3456 7890', orderNumber: 'A-1042' });
  });

  it('kegagalan percobaan: ONCE pulih di percobaan kedua', async () => {
    await expect(classify.execute(ctx('Hi', { testFailure: 'ONCE' }))).rejects.toMatchObject({ retryable: true });
    await expect(classify.execute(ctx('Hi', { testFailure: 'ONCE' }, 2))).resolves.toBeDefined();
    await expect(classify.execute(ctx('Hi', { testFailure: 'ALWAYS' }, 3))).rejects.toThrow('did not answer');
  });
});
