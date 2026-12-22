import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarClock, Code2, Webhook } from 'lucide-react';
import { CopyButton } from '@/components/copy-button';
import { Glow } from '@/components/glow';
import { EASE } from '@/components/motion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { splitNames } from '@/features/builder/edit-graph';
import { formatDateTime } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { WorkflowDetail } from '@/lib/types';
import { cn } from '@/lib/utils';
import { hasUnpublishedChanges } from './publish-state';
import { WebhookHelpDialog } from './webhook-address';

/** Keadaan workflow yang berjalan sendiri: menunggu data, giliran berikutnya, atau belum terbit. */
export function TriggerCard({ workflow }: { workflow: WorkflowDetail }) {
  const [helping, setHelping] = useState(false);
  const { status, trigger, nextRunAt, webhookPath, graph } = workflow;
  const active = status === 'ACTIVE';
  const Icon = trigger === 'WEBHOOK' ? Webhook : CalendarClock;
  const title =
    status === 'DRAFT'
      ? t('Not running on its own yet')
      : status === 'PAUSED'
        ? t('Paused. Nothing starts until you resume it')
        : nextRunAt
          ? t('Next run: {when}', { when: formatDateTime(nextRunAt) })
          : t('Listening for data');
  const detail =
    status === 'DRAFT'
      ? trigger === 'WEBHOOK'
        ? t('Publish it to start whenever its address receives data.')
        : t('Publish it to run every day at the set time.')
      : hasUnpublishedChanges(workflow)
        ? t('The published version keeps running until you publish your changes.')
        : trigger === 'WEBHOOK'
          ? t('Every form or JSON sent to its address starts a run.')
          : t('Runs every day at the set time, while the server is on.');

  return (
    <section
      aria-label={t('How it starts')}
      data-workflow-status={status}
      className="relative overflow-hidden rounded-2xl border border-border/70 bg-card shadow-card"
    >
      <Glow tone={active ? 'bright' : 'soft'} />
      <div className="relative flex flex-wrap items-center gap-4 p-4 sm:px-5">
        <span className="relative flex size-11 shrink-0 items-center justify-center rounded-xl bg-trigger-soft text-trigger">
          {active && (
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-xl bg-action/30 motion-safe:animate-ping motion-safe:[animation-duration:2.4s]"
            />
          )}
          <Icon className="relative size-5" />
          <span
            aria-hidden="true"
            className={cn(
              'absolute -right-0.5 -top-0.5 size-3 rounded-full border-2 border-card transition-colors duration-500',
              active ? 'bg-action' : 'bg-muted-foreground/50',
            )}
          />
        </span>
        <div className="min-w-0 flex-1 basis-56">
          <div className="flex flex-wrap items-center gap-2">
            <AnimatePresence mode="wait" initial={false}>
              <motion.h2
                key={title}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: EASE }}
                className="font-bold tracking-tight"
              >
                {title}
              </motion.h2>
            </AnimatePresence>
            {status !== 'DRAFT' && hasUnpublishedChanges(workflow) && (
              <Badge className="bg-logic-soft text-logic">{t('Unpublished changes')}</Badge>
            )}
          </div>
          <p className="mt-0.5 text-[13px] text-muted-foreground">{detail}</p>
        </div>
        {trigger === 'WEBHOOK' && webhookPath && (
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => setHelping(true)}>
              <Code2 /> {t('Address and example')}
            </Button>
            <CopyButton text={`${window.location.origin}${webhookPath}`} label={t('Copy address')} />
            <WebhookHelpDialog
              workflow={{ ...workflow, webhookPath }}
              fields={splitNames(graph.nodes.find((n) => n.type === 'trigger.webhook')?.config.fields)}
              open={helping}
              onOpenChange={setHelping}
            />
          </div>
        )}
      </div>
    </section>
  );
}
