/**
 * Validasi environment variable saat aplikasi start.
 * Lebih baik server GAGAL start dengan pesan jelas daripada berjalan
 * dengan konfigurasi salah (misalnya JWT_SECRET kosong atau terlalu pendek).
 */
export function validateEnv(config: Record<string, unknown>) {
  const errors: string[] = [];

  if (!config.DATABASE_URL) errors.push('DATABASE_URL is required');

  const secret = typeof config.JWT_SECRET === 'string' ? config.JWT_SECRET : '';
  if (secret.length < 32) errors.push('JWT_SECRET is required, at least 32 random characters');

  if (config.NODE_ENV === 'production' && !config.FRONTEND_URL) {
    errors.push('FRONTEND_URL is required in production (used for CORS)');
  }

  if (config.ENCRYPTION_KEY && !/^[0-9a-f]{64}$/i.test(config.ENCRYPTION_KEY as string)) {
    errors.push('ENCRYPTION_KEY must be 64 hexadecimal characters (32 bytes)');
  }
  if (config.NODE_ENV === 'production') {
    if (!config.ENCRYPTION_KEY) errors.push('ENCRYPTION_KEY is required in production (encrypts connection secrets)');
    if (config.ALLOW_PRIVATE_HTTP === 'true') errors.push('ALLOW_PRIVATE_HTTP is only for tests');
  }

  const cronSecret = typeof config.CRON_SECRET === 'string' ? config.CRON_SECRET : '';
  if (cronSecret && cronSecret.length < 32) errors.push('CRON_SECRET must be at least 32 random characters');
  if (config.DEMO_MODE === 'true') {
    if (!cronSecret) errors.push('CRON_SECRET is required in demo mode (daily reset of the demo data)');
    // Siapa pun bisa masuk ke demo, jadi langkah HTTP tidak boleh menjadi alat untuk menghubungi sembarang alamat.
    if (!config.HTTP_ALLOWED_HOSTS) errors.push('HTTP_ALLOWED_HOSTS is required in demo mode');
  }

  // Nilai yang salah ketik tidak boleh diam-diam mematikan rem biaya.
  if (config.AI_DAILY_LIMIT && !/^\d+$/.test(config.AI_DAILY_LIMIT as string)) {
    errors.push('AI_DAILY_LIMIT must be a whole number');
  }

  if (errors.length) {
    throw new Error(`Invalid .env configuration:\n- ${errors.join('\n- ')}`);
  }
  return config;
}

/** Diisi oleh serverless.ts: tidak ada proses yang terus menyala, jadi timer tidak bisa diandalkan. */
export const isServerless = () => process.env.SERVERLESS === 'true';
