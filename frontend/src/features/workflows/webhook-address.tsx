import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { CopyButton } from '@/components/copy-button';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/input';
import { t } from '@/lib/i18n';
import type { WorkflowDetail } from '@/lib/types';
import { useWorkflowActions } from './queries';

const onThisComputer = () => ['localhost', '127.0.0.1'].includes(window.location.hostname);

export function WebhookAddress({ path }: { path: string }) {
  const url = `${window.location.origin}${path}`;
  return (
    <Field
      label={t('Webhook address')}
      htmlFor="webhook-address"
      hint={onThisComputer() ? t('Until FlowMind is online, this address only works on this computer.') : undefined}
    >
      <div className="flex gap-2">
        <Input
          id="webhook-address"
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
          className="h-10 font-mono text-xs"
        />
        <CopyButton text={url} label={t('Copy address')} />
      </div>
    </Field>
  );
}

/** Contoh formulir siap pakai, dan tombol untuk mengganti alamat yang bocor. */
export function WebhookHelpDialog({
  workflow,
  fields,
  open,
  onOpenChange,
}: {
  workflow: WorkflowDetail & { webhookPath: string };
  fields: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { replaceAddress } = useWorkflowActions(workflow.id);
  const [confirming, setConfirming] = useState(false);
  const form = [
    `<form method="post" action="${window.location.origin}${workflow.webhookPath}">`,
    ...fields.map((name) => `  <input name="${name}" placeholder="${name}">`),
    '  <textarea name="message"></textarea>',
    '  <button>Send</button>',
    '</form>',
  ].join('\n');

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setConfirming(false);
        onOpenChange(next);
      }}
    >
      <DialogContent
        title={t('Use this webhook')}
        description={t('Send a form or JSON to the address with POST, up to 60 times a minute.')}
        className="max-w-xl"
      >
        <div className="flex flex-col gap-5">
          <WebhookAddress path={workflow.webhookPath} />
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <h3 className="text-[13px] font-semibold">{t('A form for your website')}</h3>
              <CopyButton text={form} label={t('Copy the form')} />
            </div>
            <pre
              className="overflow-x-auto rounded-xl bg-muted p-3 font-mono text-xs leading-relaxed"
              data-lenis-prevent
            >
              {form}
            </pre>
          </div>
          <div className="rounded-xl border border-border p-3">
            <h3 className="text-[13px] font-semibold">{t('Replace the address')}</h3>
            <p className="mt-1 text-[13px] text-muted-foreground">
              {t(
                'Anyone with the address can start this workflow. If it leaked, replace it; the old one stops at once.',
              )}
            </p>
            <div className="mt-3 flex gap-2">
              {confirming ? (
                <>
                  <Button
                    variant="danger"
                    size="sm"
                    loading={replaceAddress.isPending}
                    onClick={() =>
                      replaceAddress.mutate(undefined, {
                        onSuccess: () => {
                          setConfirming(false);
                          toast.success(t('The address was replaced'));
                        },
                        onError: (e) => toast.error(e.message),
                      })
                    }
                  >
                    {t('Yes, replace it')}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setConfirming(false)}>
                    {t('Cancel')}
                  </Button>
                </>
              ) : (
                <Button variant="outline" size="sm" onClick={() => setConfirming(true)}>
                  <RefreshCw /> {t('Replace the address')}
                </Button>
              )}
            </div>
          </div>
          <DialogClose asChild>
            <Button className="self-end">{t('Done')}</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
