/**
 * Alamat situs diberikan Vercel (tanpa https://), jadi FRONTEND_URL hanya perlu diisi untuk domain lain.
 * Harus di-import paling awal: AppModule memeriksa environment variable saat di-import, bukan saat aplikasi dibuat.
 */
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
if (!process.env.FRONTEND_URL && host) process.env.FRONTEND_URL = `https://${host}`;
