import { validateEnv } from './env.js';

const base = { DATABASE_URL: 'postgresql://x', JWT_SECRET: 'j'.repeat(32) };
const production = {
  ...base,
  NODE_ENV: 'production',
  FRONTEND_URL: 'https://flowmind.test',
  ENCRYPTION_KEY: 'a'.repeat(64),
};

describe('validateEnv', () => {
  it('menerima pengaturan laptop dan produksi yang lengkap', () => {
    expect(() => validateEnv(base)).not.toThrow();
    expect(() => validateEnv(production)).not.toThrow();
  });

  it.each([
    ['ENCRYPTION_KEY is required', { ENCRYPTION_KEY: '' }],
    ['ALLOW_PRIVATE_HTTP', { ALLOW_PRIVATE_HTTP: 'true' }],
    ['CRON_SECRET must be', { CRON_SECRET: 'pendek' }],
    ['CRON_SECRET is required in demo mode', { DEMO_MODE: 'true', HTTP_ALLOWED_HOSTS: 'a.test' }],
    ['HTTP_ALLOWED_HOSTS is required', { DEMO_MODE: 'true', CRON_SECRET: 'c'.repeat(32) }],
  ])('server menolak menyala: %s', (message, over) => {
    expect(() => validateEnv({ ...production, ...over })).toThrow(message);
  });
});
