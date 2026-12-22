import { getLang, t } from './i18n';

/** Tanggal mengikuti bahasa yang dipilih dan zona waktu perangkat pengguna. */
const options = { day: 'numeric', month: 'short', year: 'numeric' } as const;
const dateFormat = { en: new Intl.DateTimeFormat('en-US', options), id: new Intl.DateTimeFormat('id-ID', options) };

export const formatDate = (iso: string) => dateFormat[getLang()].format(new Date(iso));

/** Tanggal kalender YYYY-MM-DD tanpa jam: "Dec 22" atau "22 Des". UTC agar harinya tidak bergeser. */
export const formatDay = (date: string, weekday = false) =>
  new Intl.DateTimeFormat(getLang() === 'id' ? 'id-ID' : 'en-US', {
    day: 'numeric',
    month: 'short',
    weekday: weekday ? 'long' : undefined,
    timeZone: 'UTC',
  }).format(new Date(date));

const timeOptions = { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } as const;
const dateTimeFormat = {
  en: new Intl.DateTimeFormat('en-US', timeOptions),
  id: new Intl.DateTimeFormat('id-ID', timeOptions),
};

export const formatDateTime = (iso: string) => dateTimeFormat[getLang()].format(new Date(iso));

/** Lama waktu antara dua titik. */
export const formatElapsed = (from: string, to: string) =>
  formatDuration(Math.max(0, new Date(to).getTime() - new Date(from).getTime()));

/** "2.6 sec" atau "2,6 dtk", dan menit jika satu menit atau lebih. */
export function formatDuration(ms: number) {
  const seconds = ms / 1000;
  const [value, unit] = seconds < 60 ? [seconds, 'second'] : [seconds / 60, 'minute'];
  const format = new Intl.NumberFormat(getLang(), {
    style: 'unit',
    unit,
    unitDisplay: 'short',
    maximumFractionDigits: 1,
  });
  return seconds < 0.05 ? `< ${format.format(0.1)}` : format.format(value);
}

export function relativeTime(iso: string, now = new Date()) {
  const minutes = Math.floor(Math.max(0, now.getTime() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return t('just now');
  if (minutes < 60) return minutes === 1 ? t('1 minute ago') : t('{n} minutes ago', { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? t('1 hour ago') : t('{n} hours ago', { n: hours });
  const days = Math.floor(hours / 24);
  if (days < 7) return days === 1 ? t('1 day ago') : t('{n} days ago', { n: days });
  return formatDate(iso);
}

export const formatNumber = (n: number) => n.toLocaleString(getLang() === 'id' ? 'id-ID' : 'en-US');

/** Judul kelompok hari di riwayat: "Hari ini", "Kemarin", atau tanggalnya. */
export function dayLabel(iso: string, now = new Date()) {
  const day = new Date(iso).toDateString();
  if (day === now.toDateString()) return t('Today');
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  return day === yesterday.toDateString() ? t('Yesterday') : formatDate(iso);
}
