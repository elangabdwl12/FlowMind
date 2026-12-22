import { t, translate } from '@/lib/i18n';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { FilePlus2 } from 'lucide-react';
import { toast } from 'sonner';
import { FormError } from '@/components/auth/auth-layout';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/input';
import type { Workflow } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useTemplates, useWorkflowMutations } from './queries';
import { StepIcon } from './step-icons';

const schema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80, 'Name must be at most 80 characters'),
  description: z.string().trim().max(300, 'Description must be at most 300 characters'),
});
type FormValues = z.infer<typeof schema>;

/** Buat workflow baru (kosong atau dari template), atau ubah nama dan deskripsi workflow yang ada. */
export function WorkflowFormDialog({
  open,
  onOpenChange,
  workflow,
  templateKey,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workflow?: Workflow;
  templateKey?: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={workflow ? t('Edit workflow') : t('New workflow')}
        description={workflow ? undefined : t('It opens as a draft, so nothing runs yet.')}
        className={workflow ? undefined : 'max-w-lg'}
      >
        <WorkflowForm workflow={workflow} initialTemplate={templateKey} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function WorkflowForm({
  workflow,
  initialTemplate,
  onDone,
}: {
  workflow?: Workflow;
  initialTemplate?: string;
  onDone: () => void;
}) {
  const navigate = useNavigate();
  const templates = useTemplates();
  const { create, update } = useWorkflowMutations();
  const [templateKey, setTemplateKey] = useState(initialTemplate);
  const [serverError, setServerError] = useState('');
  const initial = templates.data?.find((tpl) => tpl.key === initialTemplate);
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: workflow?.name ?? translate(initial?.name ?? ''),
      description: workflow?.description ?? translate(initial?.description ?? ''),
    },
  });

  /** Memilih template mengisi nama dan deskripsi, kecuali yang sudah diketik sendiri oleh pengguna. */
  const pick = (key?: string) => {
    const template = templates.data?.find((tpl) => tpl.key === key);
    setTemplateKey(key);
    if (!dirtyFields.name) setValue('name', translate(template?.name ?? ''));
    if (!dirtyFields.description) setValue('description', translate(template?.description ?? ''));
  };

  const onSubmit = async (values: FormValues) => {
    setServerError('');
    try {
      if (workflow) {
        await update.mutateAsync({ id: workflow.id, ...values });
        toast.success(t('Workflow updated'));
        onDone();
      } else {
        const created = await create.mutateAsync({ ...values, templateKey });
        toast.success(t('"{name}" created as a draft', { name: created.name }));
        onDone();
        // Workflow kosong belum punya apa-apa untuk dilihat, jadi langsung ke Builder.
        navigate(templateKey ? `/workflows/${created.id}` : `/workflows/${created.id}/builder`);
      }
    } catch (e) {
      setServerError((e as Error).message);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      <FormError message={serverError} />
      {!workflow && (
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-semibold">{t('Start from')}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            <StartOption label={t('Blank workflow')} checked={!templateKey} onPick={() => pick(undefined)}>
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-muted text-muted-foreground">
                <FilePlus2 className="size-[18px]" />
              </span>
            </StartOption>
            {templates.data?.map((tpl) => (
              <StartOption
                key={tpl.key}
                label={translate(tpl.name)}
                checked={templateKey === tpl.key}
                onPick={() => pick(tpl.key)}
              >
                <StepIcon type={tpl.steps[0]} />
              </StartOption>
            ))}
          </div>
        </fieldset>
      )}
      <Field label={t('Name')} htmlFor="workflow-name" error={errors.name?.message}>
        <Input
          id="workflow-name"
          placeholder={t('Example: Sort support emails')}
          aria-invalid={!!errors.name}
          {...register('name')}
        />
      </Field>
      <Field label={t('Description (optional)')} htmlFor="workflow-description" error={errors.description?.message}>
        <Input id="workflow-description" aria-invalid={!!errors.description} {...register('description')} />
      </Field>
      <div className="flex justify-end gap-2">
        <DialogClose asChild>
          <Button variant="outline">{t('Cancel')}</Button>
        </DialogClose>
        <Button type="submit" loading={isSubmitting}>
          {workflow ? t('Save') : t('Create draft')}
        </Button>
      </div>
    </form>
  );
}

function StartOption({
  label,
  checked,
  onPick,
  children,
}: {
  label: string;
  checked: boolean;
  onPick: () => void;
  children: React.ReactNode;
}) {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-center gap-2.5 rounded-xl border p-2 text-[13px] font-semibold leading-tight transition-colors duration-200 hover:border-primary/50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
        checked ? 'border-primary bg-primary-soft' : 'border-border',
      )}
    >
      <input type="radio" name="start-from" className="sr-only" checked={checked} onChange={onPick} />
      {children}
      {label}
    </label>
  );
}

export function DeleteWorkflowDialog({
  workflow,
  onClose,
  onDeleted,
}: {
  workflow: Workflow | null;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const { remove } = useWorkflowMutations();
  return (
    <Dialog open={!!workflow} onOpenChange={(open) => !open && onClose()}>
      {workflow && (
        <DialogContent title={t('Delete "{name}"?', { name: workflow.name })} description={t('This cannot be undone.')}>
          <div className="flex justify-end gap-2">
            <DialogClose asChild>
              <Button variant="outline">{t('Cancel')}</Button>
            </DialogClose>
            <Button
              variant="danger"
              loading={remove.isPending}
              onClick={() =>
                remove.mutate(workflow.id, {
                  onSuccess: () => {
                    toast.success(t('Workflow deleted'));
                    onClose();
                    onDeleted?.();
                  },
                  onError: (e) => toast.error(e.message),
                })
              }
            >
              {t('Delete workflow')}
            </Button>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}
