import type { PrismaClient } from '../generated/prisma/client.js';
import { DEMO_USERS, DEMO_WORKSPACE_SLUG, seedDemoData } from './demo-data.js';
import { seedDemoRuns } from './demo-runs.js';

/** Akun dan workspace buatan pengunjung demo disimpan selama ini, lalu dihapus. */
export const VISITOR_DAYS = 7;

/** Khusus demo online: isi workspace contoh dikembalikan, dan data pengunjung lama dihapus. */
export async function resetDemo(prisma: PrismaClient, now = new Date()) {
  const createdAt = { lt: new Date(now.getTime() - VISITOR_DAYS * 24 * 60 * 60 * 1000) };
  await prisma.workspace.deleteMany({ where: { createdAt, slug: { not: DEMO_WORKSPACE_SLUG } } });
  await prisma.user.deleteMany({ where: { createdAt, email: { notIn: DEMO_USERS.map((u) => u.email) } } });
  await seedDemoData(prisma, now);
  await seedDemoRuns(prisma, now);
}

/** Reset terjadwal berjalan sekali sehari. Lewat dari ini berarti jadwalnya tidak jalan. */
const MISSED_AFTER_MS = 25 * 60 * 60 * 1000;

/**
 * Cadangan jika penjadwal luar tidak memanggil reset. updatedAt workspace contoh hanya berubah saat reset
 * (mengganti nama terkunci di mode demo). Syarat itu ada di UPDATE, jadi hanya satu server yang mengerjakannya.
 */
export async function resetDemoIfMissed(prisma: PrismaClient, now = new Date()) {
  const { count } = await prisma.workspace.updateMany({
    where: { slug: DEMO_WORKSPACE_SLUG, updatedAt: { lt: new Date(now.getTime() - MISSED_AFTER_MS) } },
    data: { updatedAt: now },
  });
  if (count) await resetDemo(prisma, now);
  return count > 0;
}
