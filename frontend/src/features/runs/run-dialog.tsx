import { useState } from 'react';
import { useNavigate } from 'react-router';
import { FlaskConical, Play, Send } from 'lucide-react';
import { FormError } from '@/components/auth/auth-layout';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { t, type TextKey } from '@/lib/i18n';
import { isSimulatedAction, isSimulatedAi, splitNames } from '@/features/builder/edit-graph';
import type { Run, TestFailure, WorkflowDetail } from '@/lib/types';
import { useStartRun } from './queries';
import { stepName } from '@/features/workflows/step-meta';

const FAILURES: { value: '' | TestFailure; label: TextKey }[] = [
  { value: '', label: 'No failure' },
  { value: 'ONCE', label: 'Fail once, then recover' },
  { value: 'ALWAYS', label: 'Keep failing' },
];

export function RunDialog({
  workflow,
  open,
  onOpenChange,
  onStarted,
}: {
  workflow: WorkflowDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Bawaannya membuka halaman eksekusi; Builder menampilkannya langsung di kanvas. */
  onStarted?: (run: Run) => void;
}) {
  const navigate = useNavigate();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t('Run "{name}"', { name: workflow.name })}
        description={t('It uses the current draft. You can follow every step live.')}
        className="max-w-lg"
      >
        <RunForm workflow={workflow} onStarted={onStarted ?? ((run) => navigate(`/runs/${run.id}`))} />
      </DialogContent>
    </Dialog>
  );
}

function RunForm({ workflow, onStarted }: { workflow: WorkflowDetail; onStarted: (run: Run) => void }) {
  const start = useStartRun();
  const [message, setMessage] = useState<string>(() =>
    t('Hi, my order A-1042 has not arrived yet and I need it today. Can you help?'),
  );
  const [testFailure, setTestFailure] = useState<'' | TestFailure>('');
  // Jadwal tidak membawa data masukan; langkah pertamanya yang mengambil data.
  const needsMessage = workflow.trigger !== 'SCHEDULE';
  const { nodes } = workflow.graph;
  const extraFields = splitNames(nodes.find((n) => n.type === 'trigger.webhook')?.config.fields);
  const [extra, setExtra] = useState<Record<string, string>>({});
  const hasSimulated = nodes.some((n) => isSimulatedAi(n) || isSimulatedAction(n));
  const live = nodes.filter(
    (n) => /^(ai|action)\./.test(n.type) && n.type !== 'action.notify' && !isSimulatedAi(n) && !isSimulatedAction(n),
  );

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start.mutate(
      {
        workflowId: workflow.id,
        message: needsMessage ? message : undefined,
        data: extraFields.length ? Object.fromEntries(extraFields.map((f) => [f, extra[f] ?? ''])) : undefined,
        testFailure: testFailure || undefined,
      },
      { onSuccess: onStarted },
    );
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <FormError message={start.error?.message ?? ''} />
      {needsMessage && (
        <Field
          label={t('Test message')}
          htmlFor="run-message"
          hint={t('This stands in for the data the trigger would receive.')}
        >
          <Textarea
            id="run-message"
            rows={4}
            maxLength={5000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </Field>
      )}
      {extraFields.map((field) => (
        <Field key={field} label={field} htmlFor={`run-${field}`}>
          <Input
            id={`run-${field}`}
            maxLength={1000}
            value={extra[field] ?? ''}
            onChange={(e) => setExtra({ ...extra, [field]: e.target.value })}
          />
        </Field>
      ))}
      {live.length > 0 && (
        <p className="flex gap-2.5 rounded-xl bg-action-soft p-3 text-[13px] text-action">
          <Send className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('This really sends data out: {steps}', { steps: live.map((n) => stepName(n.name)).join(', ') })}
        </p>
      )}
      {hasSimulated && (
        <>
          <Field label={t('Test a failure')} htmlFor="run-failure">
            <Select
              id="run-failure"
              className="h-11"
              value={testFailure}
              onChange={(e) => setTestFailure(e.target.value as '' | TestFailure)}
            >
              {FAILURES.map(({ value, label }) => (
                <option key={value} value={value}>
                  {t(label)}
                </option>
              ))}
            </Select>
          </Field>
          <p className="flex gap-2.5 rounded-xl bg-trigger-soft p-3 text-[13px] text-trigger">
            <FlaskConical className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t('Steps without an AI, address, or connection are simulated.')}
          </p>
        </>
      )}
      <div className="flex justify-end gap-2">
        <DialogClose asChild>
          <Button variant="outline">{t('Cancel')}</Button>
        </DialogClose>
        <Button type="submit" loading={start.isPending}>
          {!start.isPending && <Play className="fill-current" />} {t('Start run')}
        </Button>
      </div>
    </form>
  );
}
