import { formatDuration, relativeTime } from './format';

describe('relativeTime', () => {
  const now = new Date('2026-12-22T12:00:00Z');
  it.each([
    ['2026-12-22T11:59:40Z', 'just now'],
    ['2026-12-22T11:59:00Z', '1 minute ago'],
    ['2026-12-22T09:00:00Z', '3 hours ago'],
    ['2026-12-20T12:00:00Z', '2 days ago'],
    ['2026-12-10T12:00:00Z', 'Dec 10, 2026'],
  ])('%s → %s', (iso, expected) => expect(relativeTime(iso, now)).toBe(expected));
});

describe('formatDuration', () => {
  it.each([
    [4, '< 0.1 sec'],
    [2600, '2.6 sec'],
    [90_000, '1.5 min'],
  ])('%i ms → %s', (ms, expected) => expect(formatDuration(ms)).toBe(expected));
});
