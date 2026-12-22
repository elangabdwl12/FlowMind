import 'dotenv/config';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface.js';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { PrismaExceptionFilter } from './common/filters/prisma-exception.filter.js';

/**
 * Membuat aplikasi NestJS lengkap dengan pengaturan keamanan, validasi, dan CORS.
 * Dipisah dari main.ts agar bisa dipakai ulang (test, serverless).
 */
export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.use(helmet());
  app.use(cookieParser());

  // Jumlah proxy di depan server, agar IP asli pengguna terbaca (untuk rate limiting nanti).
  const trustProxy = process.env.TRUST_PROXY ?? '1';
  app.set('trust proxy', trustProxy === 'true' ? true : Number(trustProxy));

  // Respons API berisi data pribadi: jangan disimpan di cache browser/CDN.
  app.use((_req: unknown, res: { setHeader(k: string, v: string): void }, next: () => void) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.setGlobalPrefix('api');
  const origin = process.env.FRONTEND_URL ?? 'http://localhost:5175';
  // Formulir di situs mana pun boleh mengirim ke webhook (tanpa cookie). Selain itu hanya frontend sendiri.
  app.enableCors((req: { url: string }, done: (error: null, options: CorsOptions) => void) =>
    done(null, req.url.startsWith('/api/hooks/') ? { origin: '*', methods: 'POST' } : { origin, credentials: true }),
  );

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new PrismaExceptionFilter());

  return app;
}
