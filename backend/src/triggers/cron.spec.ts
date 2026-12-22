import type { PrismaService } from '../prisma/prisma.service.js';
import { CronController, hasCronSecret } from './cron.controller.js';
import type { Maintenance } from './maintenance.js';

const SECRET = 's'.repeat(32);

describe('Endpoint penjadwal', () => {
  afterEach(() => vi.unstubAllEnvs());

  const setup = () => {
    const maintenance = { tick: vi.fn() };
    return { maintenance, cron: new CronController({} as PrismaService, maintenance as unknown as Maintenance) };
  };

  it('tanpa CRON_SECRET di server, tidak ada yang bisa masuk', () => {
    for (const header of [undefined, '', 'Bearer ', 'Bearer undefined']) {
      expect(hasCronSecret(header, undefined)).toBe(false);
      expect(hasCronSecret(header, '')).toBe(false);
    }
    expect(hasCronSecret(`Bearer ${SECRET}`, SECRET)).toBe(true);
  });

  it('menolak rahasia yang salah dan menjalankan pemeriksaan untuk yang benar', async () => {
    vi.stubEnv('CRON_SECRET', SECRET);
    const { cron, maintenance } = setup();
    await expect(cron.tick('Bearer salah')).rejects.toThrow('Forbidden');
    expect(maintenance.tick).not.toHaveBeenCalled();
    await expect(cron.tick(`Bearer ${SECRET}`)).resolves.toEqual({ ok: true });
  });

  it('di luar mode demo, data tidak pernah dihapus walau rahasianya benar', async () => {
    vi.stubEnv('CRON_SECRET', SECRET);
    vi.stubEnv('DEMO_MODE', 'false');
    await expect(setup().cron.reset(`Bearer ${SECRET}`)).rejects.toThrow('Forbidden');
  });
});
