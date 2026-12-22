import { motion } from 'motion/react';
import { Badge } from '@/components/ui/badge';
import { t } from '@/lib/i18n';
import type { RunStatus } from '@/lib/types';
import { cn } from '@/lib/utils';
import { RUN_STATUS } from './run-status';

export function RunBadge({ status }: { status: RunStatus }) {
  const { label, className } = RUN_STATUS[status];
  return <Badge className={className}>{t(label)}</Badge>;
}

/** Lingkaran ikon status. key={status}: setiap pergantian status muncul dengan pantulan kecil. */
export function RunStatusIcon({ status, className }: { status: RunStatus; className?: string }) {
  const { icon: Icon, className: color, spin } = RUN_STATUS[status];
  return (
    <motion.span
      key={status}
      initial={{ scale: 0.3 }}
      animate={{ scale: 1 }}
      transition={{ type: 'spring', stiffness: 480, damping: 17 }}
      className={cn('flex size-9 shrink-0 items-center justify-center rounded-full', color, className)}
    >
      <Icon className={cn('size-[18px]', spin && 'motion-safe:animate-spin')} strokeWidth={2.6} aria-hidden="true" />
    </motion.span>
  );
}
