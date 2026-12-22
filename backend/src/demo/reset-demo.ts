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
