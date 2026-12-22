import type { WorkflowGraph } from './graph.js';

const MINUTE = 60_000;

/** Selisih zona waktu terhadap UTC pada satu saat, dalam milidetik. */
function offsetAt(at: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const local = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
  return local - Math.floor(at / MINUTE) * MINUTE;
}

/**
 * Kapan jam "HH:MM" berikutnya terjadi di zona waktu itu, setelah `after`. Dihitung ulang setiap kali,
 * jadi jadwal pukul 08:00 tetap pukul 08:00 di negara yang memajukan jam di musim panas.
 */
export function nextOccurrence(time: string, timeZone: string, after = new Date()) {
  const [hour, minute] = time.split(':').map(Number);
  const today = new Date(after.getTime() + offsetAt(after.getTime(), timeZone));
  for (let day = 0; ; day++) {
    const local = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + day, hour, minute);
    const guess = local - offsetAt(local, timeZone);
    const at = local - offsetAt(guess, timeZone);
    if (at > after.getTime()) return new Date(at);
  }
}

/** Giliran berikutnya untuk graf yang diterbitkan, atau null jika pemicunya bukan jadwal. */
export function nextRunOf({ nodes }: WorkflowGraph, timeZone: string, after?: Date) {
  const schedule = nodes.find((n) => n.type === 'trigger.schedule');
  return schedule ? nextOccurrence(schedule.config.time, timeZone, after) : null;
}
