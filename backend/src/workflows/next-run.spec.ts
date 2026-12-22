import { nextOccurrence } from './next-run.js';

const next = (time: string, zone: string, after: string) => nextOccurrence(time, zone, new Date(after)).toISOString();

describe('nextOccurrence', () => {
  it('memakai jam setempat, bukan jam server', () => {
    expect(next('08:00', 'Asia/Jakarta', '2026-12-22T00:30:00Z')).toBe('2026-12-22T01:00:00.000Z');
    expect(next('08:00', 'America/New_York', '2026-12-22T00:30:00Z')).toBe('2026-12-22T13:00:00.000Z');
  });

  it('pindah ke besok jika jamnya sudah lewat atau tepat sekarang', () => {
    expect(next('08:00', 'Asia/Jakarta', '2026-12-22T01:00:00Z')).toBe('2026-12-23T01:00:00.000Z');
    expect(next('23:30', 'Asia/Jakarta', '2026-12-31T16:45:00Z')).toBe('2027-01-01T16:30:00.000Z');
  });

  it('tetap pukul 08:00 setelah jam dimajukan dan dimundurkan', () => {
    expect(next('08:00', 'America/New_York', '2026-03-07T14:00:00Z')).toBe('2026-03-08T12:00:00.000Z');
    expect(next('08:00', 'America/New_York', '2026-10-31T13:00:00Z')).toBe('2026-11-01T13:00:00.000Z');
  });

  it('jam yang dilompati tetap menghasilkan waktu di hari yang sama', () => {
    // 8 Maret 2026 pukul 02:30 tidak ada di New York.
    expect(next('02:30', 'America/New_York', '2026-03-08T05:00:00Z')).toMatch(/^2026-03-08T0[67]:30/);
  });
});
