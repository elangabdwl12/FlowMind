import type { StepData } from './step.js';

/** Ganti {{nama}} dengan data dari langkah sebelumnya. Data yang tidak ada menjadi teks kosong. */
export const fill = (template: string, data: StepData, encode: (value: string) => string = (v) => v) =>
  template.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (_match, name: string) =>
    Object.hasOwn(data, name) ? encode(String(data[name])) : '',
  );
