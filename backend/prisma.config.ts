// Konfigurasi Prisma CLI. Sejak Prisma 7, alamat database dibaca dari .env di sini,
// bukan ditulis di schema.prisma.
import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: env('DATABASE_URL'),
  },
});
