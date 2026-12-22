import { defineConfig, devices } from '@playwright/test';
import { API_PORT, BACKEND_DIR, E2E_DATABASE_URL, FRONTEND_DIR, JWT_SECRET, WEB_PORT } from './env.js';

// Di Windows memakai Microsoft Edge yang sudah terpasang (tanpa unduh browser).
// Di sistem lain memakai Chromium bawaan Playwright (npx playwright install chromium).
const channel = process.env.E2E_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : undefined);

/**
 * Playwright menyalakan backend + frontend versi test, lalu membuka browser sungguhan.
 * Keduanya dibangun ke folder dist-e2e dan memakai port sendiri (3102 dan 5176), jadi
 * tidak bentrok dengan server development (3002 dan 5175) yang mungkin sedang berjalan.
 */
export default defineConfig({
  testDir: './tests',
  globalSetup: './global-setup.ts',
  fullyParallel: false, // satu database dipakai bersama, jadi test berjalan berurutan
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    locale: 'en-US',
    timezoneId: 'Asia/Jakarta',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel } }],
  webServer: [
    {
      name: 'backend',
      command: 'npx tsc -p tsconfig.build.json --outDir dist-e2e && node dist-e2e/main.js',
      cwd: BACKEND_DIR,
      url: `http://localhost:${API_PORT}/api/health`,
      timeout: 120_000,
      reuseExistingServer: false,
      env: {
        DATABASE_URL: E2E_DATABASE_URL,
        JWT_SECRET: JWT_SECRET ?? '',
        PORT: String(API_PORT),
        FRONTEND_URL: `http://localhost:${WEB_PORT}`,
        ALLOW_PRIVATE_HTTP: 'true', // langkah HTTP di test mengirim ke server tiruan di localhost
      },
    },
    {
      name: 'frontend',
      // Versi build produksi (vite preview), sama seperti yang akan di-deploy; proxy /api tetap berlaku.
      command: `npx vite build --outDir dist-e2e && npx vite preview --outDir dist-e2e --port ${WEB_PORT} --strictPort`,
      cwd: FRONTEND_DIR,
      url: `http://localhost:${WEB_PORT}`,
      timeout: 180_000,
      reuseExistingServer: false,
      env: { API_PROXY_TARGET: `http://localhost:${API_PORT}` },
    },
  ],
});
