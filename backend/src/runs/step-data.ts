import type { StepData } from './engine/step.js';

const MAX_FIELDS = 50;
const MAX_VALUE = 5000;
const FIELD_NAME = /^[\w.-]{1,60}$/;

/**
 * Ubah isi kiriman menjadi data langkah: satu tingkat, dengan nama kolom yang bisa dipakai di {{nama}}.
 * Isi bertingkat disimpan sebagai teks JSON. null = kirimannya bukan objek.
 */
export function toStepData(body: unknown): StepData | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const fields = Object.entries(body)
    .filter(([key, value]) => FIELD_NAME.test(key) && value !== null && value !== undefined)
    .slice(0, MAX_FIELDS)
    .map(([key, value]: [string, unknown]) => {
      if (typeof value === 'number' || typeof value === 'boolean') return [key, value] as const;
      return [key, (typeof value === 'string' ? value : JSON.stringify(value)).slice(0, MAX_VALUE)] as const;
    });
  return Object.fromEntries(fields) as StepData;
}
