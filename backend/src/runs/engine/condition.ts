import { StepError, type StepData, type StepExecutor } from './step.js';

const text = (v: unknown) => String(v).trim().toLowerCase();

const OPERATORS: Record<string, (actual: string, expected: string) => boolean> = {
  equals: (a, b) => a === b,
  not_equals: (a, b) => a !== b,
  contains: (a, b) => a.includes(b),
  greater_than: (a, b) => Number(a) > Number(b),
  less_than: (a, b) => Number(a) < Number(b),
};

/** Bandingkan satu field dari langkah sebelumnya dengan nilai di pengaturan. Huruf besar/kecil diabaikan. */
export function evaluate(config: Record<string, string>, data: StepData) {
  const operator = Object.hasOwn(OPERATORS, config.operator ?? '') ? OPERATORS[config.operator] : undefined;
  if (!operator || !config.field) throw new StepError('This condition is not set up yet');
  if (!Object.hasOwn(data, config.field)) {
    throw new StepError('The field this condition checks was not found in earlier steps');
  }
  return operator(text(data[config.field]), text(config.value ?? ''));
}

export const condition: StepExecutor = {
  execute({ node, data }) {
    const branch = evaluate(node.config, data) ? 'yes' : 'no';
    return { output: { result: branch }, branch };
  },
};
