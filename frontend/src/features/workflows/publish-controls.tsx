import { AnimatePresence, motion } from 'motion/react';
import { Pause, Play, Rocket } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { t } from '@/lib/i18n';
import type { WorkflowDetail } from '@/lib/types';
import { hasUnpublishedChanges } from './publish-state';
import { useWorkflowActions } from './queries';

const pop = {
  initial: { opacity: 0, scale: 0.85 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.85 },
  transition: { type: 'spring', stiffness: 420, damping: 26 },
} as const;

/** Terbitkan, jeda, atau lanjutkan. Workflow manual tidak perlu terbit karena dijalankan dengan tombol. */
export function PublishControls({
  workflow,
  changed = false,
  prepare,
  disabled,
}: {
  workflow: WorkflowDetail;
  /** Ada perubahan di Builder yang belum sampai ke server. */
  changed?: boolean;
  /** Dijalankan sebelum terbit: mengembalikan nomor revisi, atau null jika belum siap. */
  prepare?: () => Promise<number | null>;
  disabled?: boolean;
}) {
  const { publish, pause, resume } = useWorkflowActions(workflow.id);
  const { status, trigger } = workflow;
  const outdated = changed || hasUnpublishedChanges(workflow);
  const canPublish = trigger !== 'MANUAL' && (status === 'DRAFT' || outdated);
  const onError = (e: Error) => toast.error(e.message);

  const startPublish = async () => {
    try {
      const revision = prepare ? await prepare() : workflow.draftRevision;
      if (revision === null) return;
      await publish.mutateAsync(revision);
      toast.success(
        trigger === 'WEBHOOK' ? t('Published. It now waits for data') : t('Published. It now runs every day'),
      );
    } catch (e) {
      onError(e as Error);
    }
  };

  return (
    <AnimatePresence initial={false} mode="popLayout">
      {status === 'ACTIVE' && (
        <motion.span key="pause" {...pop}>
          <Button
            variant="outline"
            loading={pause.isPending}
            onClick={() => pause.mutate(undefined, { onSuccess: () => toast.success(t('Paused')), onError })}
          >
            {!pause.isPending && <Pause className="fill-current" />} {t('Pause')}
          </Button>
        </motion.span>
      )}
      {status === 'PAUSED' && (
        <motion.span key="resume" {...pop}>
          <Button
            variant={canPublish ? 'outline' : 'default'}
            loading={resume.isPending}
            onClick={() => resume.mutate(undefined, { onSuccess: () => toast.success(t('Active again')), onError })}
          >
            {!resume.isPending && <Play className="fill-current" />} {t('Resume')}
          </Button>
        </motion.span>
      )}
      {canPublish && (
        <motion.span key="publish" {...pop}>
          <Button className="group" loading={publish.isPending} disabled={disabled} onClick={() => void startPublish()}>
            {!publish.isPending && (
              <Rocket className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            )}
            {status === 'DRAFT' ? t('Publish') : t('Publish changes')}
          </Button>
        </motion.span>
      )}
    </AnimatePresence>
  );
}
