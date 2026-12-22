import { Link } from 'react-router';
import { motion } from 'motion/react';
import { EASE } from '@/components/motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useRunStats } from '@/features/runs/queries';
import { formatDay, formatNumber } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { RunStats } from '@/lib/types';
import { cn } from '@/lib/utils';

/** Pemakaian AI sungguhan. Kegagalan memuat sudah ditampilkan oleh grafik eksekusi, jadi di sini cukup kosong. */
export function AiUsage() {
  const stats = useRunStats();
  if (!stats.data) return null;
  const { days, last24h, limit } = stats.data.ai;
  const steps = days.reduce((n, d) => n + d.steps, 0);
  const tokens = days.reduce((n, d) => n + d.tokens, 0);
  const nearLimit = last24h >= limit * 0.8;

  return (
    <Card role="region" aria-label={t('AI usage')}>
      <CardHeader>
        <CardTitle>{t('AI usage')}</CardTitle>
        <span className="text-xs text-muted-foreground">{t('Last 14 days')}</span>
      </CardHeader>
      <CardContent>
        {steps === 0 ? (
          <p className="text-[13px] text-muted-foreground">
            {t('No real AI steps yet. Add an AI, then choose it in an AI step.')}{' '}
            <Link to="/connections" className="font-semibold text-primary hover:underline">
              {t('Open connections')}
            </Link>
          </p>
        ) : (
          <>
            <p className="text-3xl font-extrabold tracking-tight">{formatNumber(steps)}</p>
            <p className="text-[13px] text-muted-foreground">
              {t('AI steps, {n} tokens in total', { n: formatNumber(tokens) })}
            </p>
            <DayBars days={days} />
            <p className="mt-4 flex justify-between gap-3 text-[13px]">
              <span className="text-muted-foreground">{t('Used in the last 24 hours')}</span>
              <span className={cn('font-semibold tabular-nums', nearLimit && 'text-danger')}>
                {t('{used} of {limit}', { used: formatNumber(last24h), limit: formatNumber(limit) })}
              </span>
            </p>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
              <motion.div
                className={cn('h-full origin-left rounded-full', nearLimit ? 'bg-danger' : 'bg-primary')}
                style={{ width: `${Math.min(100, (last24h / Math.max(limit, 1)) * 100)}%` }}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ delay: 0.3, duration: 0.9, ease: EASE }}
              />
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** Satu batang per hari. Angkanya muncul saat batangnya ditunjuk, dan terbaca oleh pembaca layar. */
function DayBars({ days }: { days: RunStats['ai']['days'] }) {
  const max = Math.max(...days.map((d) => d.steps));
  return (
    <ul className="mt-4 flex h-16 items-end gap-1 border-b border-border" aria-label={t('AI steps per day')}>
      {days.map(({ date, steps }, i) => (
        <li key={date} className="group relative flex h-full flex-1 items-end">
          <motion.span
            aria-hidden="true"
            className="w-full origin-bottom rounded-t bg-primary transition-opacity group-hover:opacity-70"
            style={{ height: `${(steps / max) * 100}%` }}
            initial={{ scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={{ delay: 0.2 + i * 0.03, duration: 0.6, ease: EASE }}
          />
          <span
            className={cn(
              'pointer-events-none absolute bottom-full z-10 mb-1 whitespace-nowrap rounded-lg border border-border bg-card px-2 py-1 text-xs opacity-0 shadow-lift transition-opacity group-hover:opacity-100',
              i < days.length / 2 ? 'left-0' : 'right-0',
            )}
          >
            {formatDay(date)}: <strong className="tabular-nums">{steps}</strong>
          </span>
        </li>
      ))}
    </ul>
  );
}
