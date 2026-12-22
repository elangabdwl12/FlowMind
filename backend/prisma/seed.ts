/**
 * Mengisi akun, workspace, dan workflow demo. Jalankan: npm run db:seed
 * Aman dijalankan berulang; hanya workflow di workspace demo yang dibuat ulang.
 *
 * --demo-only: tidak melakukan apa pun di luar mode demo. Dipakai saat deploy, karena password akun contoh
 * diketahui semua orang dan tidak boleh ada di server sungguhan.
 *
 * npm run db:seed:runs hanya menambah riwayat eksekusi contoh, tanpa membuat ulang workflow.
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { isDemoMode } from '../src/common/guards/demo-mode.guard.js';
import { DEMO_PASSWORD, DEMO_USERS, seedDemoData } from '../src/demo/demo-data.js';
import { seedDemoRuns } from '../src/demo/demo-runs.js';
import { PrismaClient } from '../src/generated/prisma/client.js';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

async function main() {
  if (process.argv.includes('--demo-only') && !isDemoMode())
    return console.log('Bukan mode demo: tidak ada data contoh.');
  if (!process.argv.includes('--runs-only')) {
    const workspace = await seedDemoData(prisma);
    console.log(`Workspace demo "${workspace.name}" siap.`);
    for (const u of DEMO_USERS) console.log(`- ${u.email} (${u.role}), password: ${DEMO_PASSWORD}`);
  }
  console.log(`${await seedDemoRuns(prisma)} eksekusi contoh ditambahkan.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
