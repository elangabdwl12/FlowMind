import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { motion } from 'motion/react';
import { ExternalLink, X } from 'lucide-react';
import { EASE } from '@/components/motion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { RunBadge, RunStatusIcon } from '@/features/runs/run-badge';
import { formatElapsed } from '@/lib/format';
import { t, translate } from '@/lib/i18n';
import type { RunDetail } from '@/lib/types';
import { stepName } from '@/features/workflows/step-meta';

/** Hasil uji di bawah kanvas: satu baris per langkah, muncul seiring langkahnya menyala. */
export function TestPanel({ run, onClose }: { run: RunDetail; onClose: () => void }) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    list.current?.scrollTo?.({ top: list.current.scrollHeight, behavior: 'smooth' });
  }, [run.steps.length]);

  return (
    <motion.section
      aria-label={t('Test result')}
      initial={{ y: 40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.35, ease: EASE }}
      className="flex max-h-72 shrink-0 flex-col border-t border-border bg-card"
    >
      <div className="flex items-center gap-3 px-4 py-2.5">
        <h2 className="text-sm font-bold tracking-tight">{t('Test result')}</h2>
        <span role="status" data-run-status={run.status}>
          <RunBadge status={run.status} />
        </span>
        <Link
          to={`/runs/${run.id}`}
          className="ml-auto inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary hover:underline"
        >
          {t('Open run')} <ExternalLink className="size-3.5" />
        </Link>
        <Button variant="ghost" size="icon-sm" aria-label={t('Close test result')} onClick={onClose}>
          <X />
        </Button>
      </div>
      <ol ref={list} data-lenis-prevent className="overflow-y-auto px-4 pb-3">
        {run.steps.map((step) => (
          <motion.li
            key={step.nodeId}
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.3, ease: EASE }}
            className="flex gap-3 border-t border-border py-2.5 text-[13px] first:border-t-0"
          >
            <RunStatusIcon status={step.status} className="size-6 [&_svg]:size-3.5" />
            <div className="min-w-0 flex-1">
              <p className="flex min-h-6 items-center gap-2">
                <span className="truncate font-semibold">
                  {stepName(run.graph.nodes.find((n) => n.id === step.nodeId)?.name ?? '')}
                </span>
                {step.simulated && <Badge className="bg-trigger-soft text-trigger">{t('Simulated')}</Badge>}
                <span className="ml-auto shrink-0 tabular-nums text-muted-foreground">
                  {step.finishedAt && formatElapsed(step.startedAt, step.finishedAt)}
                </span>
              </p>
              {step.error && <p className="text-danger">{translate(step.error)}</p>}
              <dl className="flex flex-wrap gap-x-5 gap-y-1">
                {Object.entries(step.output ?? {}).map(([key, value]) => (
                  <div key={key} className="flex min-w-0 gap-2">
                    <dt className="shrink-0 font-mono text-xs leading-5 text-muted-foreground">{key}</dt>
                    <dd className="min-w-0 whitespace-pre-wrap break-words">{String(value)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </motion.li>
        ))}
      </ol>
    </motion.section>
  );
}
