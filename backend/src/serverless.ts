import './config/vercel-env.js';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { waitUntil } from '@vercel/functions';
import { createApp } from './app.factory.js';
import { Maintenance } from './triggers/maintenance.js';

/**
 * Titik masuk untuk Vercel. Aplikasi NestJS yang sama dengan main.ts, dibuat sekali per instance lalu dipakai ulang.
 * Tidak ada proses yang terus menyala, jadi jadwal dan eksekusi yang tertinggal diperiksa menumpang permintaan
 * yang masuk (halaman yang terbuka bertanya ke server setiap beberapa detik) dan lewat Vercel Cron sekali sehari.
 */
type Handler = (req: IncomingMessage, res: ServerResponse) => void;

const CHECK_EVERY_MS = 20_000;
let app: ReturnType<typeof build> | undefined;
let checkedAt = 0;

async function build() {
  process.env.SERVERLESS = 'true';
  const nest = await createApp();
  await nest.init();
  return { handle: nest.getHttpAdapter().getInstance() as Handler, maintenance: nest.get(Maintenance) };
}

export default async function vercelHandler(req: IncomingMessage, res: ServerResponse) {
  app ??= build();
  // Gagal menyala (misalnya database sedang bangun): permintaan berikutnya mencoba lagi dari awal.
  app.catch(() => (app = undefined));
  const { handle, maintenance } = await app;
  handle(req, res);
  if (Date.now() - checkedAt > CHECK_EVERY_MS) {
    checkedAt = Date.now();
    waitUntil(maintenance.tick());
  }
}
