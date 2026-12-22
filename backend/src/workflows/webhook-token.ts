import { timingSafeEqual } from 'node:crypto';
import type { SecretBox } from '../common/crypto/secret-box.js';

/**
 * Bagian rahasia dari alamat webhook: "<id workflow>/<tanda tangan>". Dihitung dari kunci server, jadi tidak
 * disimpan di database. Menaikkan webhookVersion menghasilkan alamat baru dan mematikan yang lama.
 */
export const webhookToken = (box: SecretBox, { id, webhookVersion }: { id: string; webhookVersion: number }) =>
  `${id}/${box.sign(`${id}:${webhookVersion}`)}`;

/** Dibandingkan dengan waktu tetap, agar isi token tidak bisa ditebak dari lamanya jawaban. */
export function sameToken(a: string, b: string) {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}
