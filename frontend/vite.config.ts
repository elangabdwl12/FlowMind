/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // "@/..." = folder src, contoh: import { Button } from '@/components/ui/button'
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5175,
    strictPort: true,
    // Saat development, request /api diteruskan ke backend NestJS di port 3002
    // (test end-to-end memakai backend lain lewat API_PROXY_TARGET).
    proxy: { '/api': process.env.API_PROXY_TARGET ?? 'http://localhost:3002' },
  },
  build: {
    rolldownOptions: {
      output: {
        // React dipisah sendiri agar cache browser tetap berlaku walau kode aplikasi berubah.
        // Library lain (Motion, GSAP, Radix, React Flow) dibiarkan dipecah otomatis mengikuti halaman yang memakainya:
        // jika dipaksa jadi satu kelompok, semuanya ikut dimuat di halaman login (Lighthouse: TBT tinggi).
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/, priority: 30 },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test-setup.ts',
    testTimeout: 40_000,
    // Setengah inti prosesor: di laptop yang sedang menjalankan server, test yang berebut CPU bisa kehabisan waktu.
    maxWorkers: '50%',
  },
});
