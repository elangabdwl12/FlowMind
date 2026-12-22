import { cn } from '@/lib/utils';

/** Logo FlowMind: dua langkah yang tersambung. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-9', className)} aria-hidden="true">
      <rect width="32" height="32" rx="9" className="fill-primary" />
      <g className="fill-primary-foreground stroke-primary-foreground">
        <path d="M10 9.5v5a4 4 0 0 0 4 4h4a4 4 0 0 1 4 4" fill="none" strokeWidth="2.4" />
        <circle cx="10" cy="9" r="3.2" stroke="none" />
        <circle cx="22" cy="23" r="3.2" stroke="none" />
      </g>
    </svg>
  );
}

export function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark />
      <span className="text-lg font-extrabold tracking-tight">FlowMind</span>
    </div>
  );
}
