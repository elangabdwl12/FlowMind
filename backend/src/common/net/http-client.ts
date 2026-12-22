import { lookup } from 'node:dns';
import * as http from 'node:http';
import * as https from 'node:https';
import { isIP, type LookupFunction } from 'node:net';
import { Injectable } from '@nestjs/common';
import { StepError } from '../../runs/engine/step.js';
import { isPublicAddress } from './public-address.js';

export interface HttpRequest {
  method: 'GET' | 'POST';
  url: string;
  headers?: Record<string, string>;
  json?: unknown;
}

export interface HttpReply {
  status: number;
  body: string;
}

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 256 * 1024;

const NOT_ALLOWED = 'This address is not allowed. Use a public http or https address';
const NO_ANSWER = 'The address could not be reached';

/** Dikirim lewat error agar bisa dibedakan dari gangguan jaringan biasa. */
class BlockedAddressError extends Error {}

/**
 * Pencarian DNS yang menolak alamat internal. Dipasang pada koneksi itu sendiri, jadi alamat yang diperiksa
 * pasti alamat yang dihubungi. Jika diperiksa terpisah, DNS bisa memberi jawaban berbeda di antaranya.
 */
const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, '');
    if (!addresses.length || !addresses.every((a) => isPublicAddress(a.address))) {
      return callback(new BlockedAddressError(), '');
    }
    if (options.all) callback(null, addresses);
    else callback(null, addresses[0].address, addresses[0].family);
  });
};

/** Satu-satunya jalan keluar ke internet untuk langkah workflow. */
@Injectable()
export class HttpClient {
  async send({ method, url, headers = {}, json }: HttpRequest): Promise<HttpReply> {
    const target = this.check(url);
    const payload = json === undefined ? undefined : JSON.stringify(json);
    const { request } = target.protocol === 'https:' ? https : http;

    try {
      return await new Promise<HttpReply>((resolve, reject) => {
        const req = request(
          target,
          {
            method,
            agent: false, // tanpa koneksi yang dipakai ulang, agar setiap permintaan melewati pemeriksaan DNS
            lookup: allowPrivate() ? undefined : publicLookup,
            signal: AbortSignal.timeout(TIMEOUT_MS),
            headers: {
              Accept: 'application/json, text/plain;q=0.9, */*;q=0.5',
              'User-Agent': 'FlowMind',
              ...(payload !== undefined && {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(payload),
              }),
              ...headers,
            },
          },
          (res) => {
            const chunks: Buffer[] = [];
            let size = 0;
            res.on('data', (chunk: Buffer) => {
              size += chunk.length;
              if (size > MAX_BYTES) req.destroy(new StepError('The answer is too large (over 256 KB)'));
              else chunks.push(chunk);
            });
            // Pengalihan sengaja tidak diikuti: tujuannya bisa alamat internal, dan kunci API bisa ikut terkirim.
            res.on('end', () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf8') }));
            res.on('error', reject);
          },
        );
        req.on('error', reject);
        req.end(payload);
      });
    } catch (e) {
      if (e instanceof StepError) throw e;
      if (e instanceof BlockedAddressError) throw new StepError(NOT_ALLOWED);
      throw new StepError(NO_ANSWER, true);
    }
  }

  private check(value: string) {
    const url = URL.canParse(value) ? new URL(value) : null;
    if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
      throw new StepError(NOT_ALLOWED);
    }
    // Alamat berupa angka tidak melewati DNS, jadi diperiksa di sini.
    const host = url.hostname.replace(/^\[|\]$/g, '');
    if (isIP(host) && !isPublicAddress(host) && !allowPrivate()) throw new StepError(NOT_ALLOWED);

    const allowed = process.env.HTTP_ALLOWED_HOSTS?.split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean);
    if (allowed?.length && !allowed.includes(host)) {
      throw new StepError('This demo can only reach a short list of addresses');
    }
    return url;
  }
}

/** Hanya untuk test end-to-end, yang memakai server tiruan di localhost. Ditolak di produksi (config/env.ts). */
const allowPrivate = () => process.env.ALLOW_PRIVATE_HTTP === 'true';

/** Error yang sesuai untuk status jawaban, atau null jika berhasil. */
export function statusError(status: number) {
  if (status >= 200 && status < 300) return null;
  if (status >= 300 && status < 400)
    return new StepError('The address redirects somewhere else. Use the final address');
  // Sibuk atau rusak sementara layak dicoba lagi; 404 atau kunci yang salah tidak akan berubah.
  return new StepError(`The server answered ${status}`, status === 408 || status === 429 || status >= 500);
}
