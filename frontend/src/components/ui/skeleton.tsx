import { cn } from '@/lib/utils';

/** Placeholder saat data dimuat, dengan kilau (shimmer) yang bergerak. */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('fm-shimmer rounded-xl bg-muted', className)} />;
}
