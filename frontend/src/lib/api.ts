import { t, translate } from '@/lib/i18n';

/**
 * Pembungkus fetch untuk API backend.
 * - Token login ada di cookie httpOnly; browser mengirimnya otomatis (credentials: 'include').
 * - Error diubah menjadi ApiError dengan pesan yang siap ditampilkan.
 * - 401 di luar login/daftar berarti sesi berakhir: aplikasi diberi tahu lewat event "flowmind:logout".
 */
const BASE_URL = import.meta.env.VITE_API_URL || '/api';
export const LOGOUT_EVENT = 'flowmind:logout';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function toError(res: Response) {
  const data = (await res.json().catch(() => null)) as { message?: string | string[] } | null;
  // NestJS mengirim message berupa string, atau array string untuk error validasi.
  const msg = Array.isArray(data?.message)
    ? data.message.map((m) => translate(m)).join(', ')
    : translate(data?.message ?? '');
  return new ApiError(res.status, msg || t('Something went wrong. Please try again'));
}

const SESSION_ENDPOINTS = ['/auth/login', '/auth/register', '/auth/me'];

async function request<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      credentials: 'include',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (e) {
    // Request yang sengaja dibatalkan (mis. kata kunci pencarian berubah) diteruskan apa adanya.
    if (signal?.aborted) throw e;
    throw new ApiError(0, t('Cannot reach the server. Check your connection'));
  }

  if (res.status === 401 && !SESSION_ENDPOINTS.includes(path)) {
    window.dispatchEvent(new Event(LOGOUT_EVENT));
  }
  if (!res.ok) throw await toError(res);
  return (res.status === 204 ? null : await res.json().catch(() => null)) as T;
}

export const api = {
  get: <T>(path: string, opts?: { signal?: AbortSignal }) => request<T>('GET', path, undefined, opts?.signal),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body ?? {}),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body ?? {}),
  delete: <T>(path: string) => request<T>('DELETE', path),
};
