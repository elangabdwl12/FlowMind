import { t, translate } from '@/lib/i18n';
import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { HoverLift, Stagger } from '@/components/motion';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useTemplates } from '@/features/workflows/queries';
import { StepChain } from '@/features/workflows/step-icons';
import { TRIGGER_LABEL } from '@/features/workflows/step-meta';
import { WorkflowFormDialog } from '@/features/workflows/workflow-dialogs';

export function TemplatesPage() {
  const templates = useTemplates();
  const [picked, setPicked] = useState<string>();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('Start from a template')}
        description={t('Every template opens as a draft, so you can change it before it runs.')}
      />
      {templates.isPending ? (
        <div className="grid gap-4 md:grid-cols-2" aria-busy="true" aria-label={t('Loading templates')}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[190px] rounded-2xl" />
          ))}
        </div>
      ) : templates.isError ? (
        <p role="alert" className="text-sm text-danger">
          {templates.error.message}
        </p>
      ) : (
        <Stagger className="grid gap-4 md:grid-cols-2">
          {templates.data.map((tpl) => (
            <HoverLift key={tpl.key} className="h-full">
              <article className="group flex h-full flex-col rounded-2xl border border-border/70 bg-card p-5 shadow-card transition-[border-color,box-shadow] duration-200 hover:border-primary/50 hover:shadow-lift">
                <StepChain steps={tpl.steps} />
                <h2 className="mt-4 text-base font-bold tracking-tight">{translate(tpl.name)}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{translate(tpl.description)}</p>
                <div className="mt-auto flex items-center justify-between pt-5">
                  <span className="text-xs text-muted-foreground">
                    {t('Starts with: {trigger}', { trigger: t(TRIGGER_LABEL[tpl.trigger]) })}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={t('Use template {name}', { name: translate(tpl.name) })}
                    onClick={() => setPicked(tpl.key)}
                  >
                    {t('Use template')} <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
                  </Button>
                </div>
              </article>
            </HoverLift>
          ))}
        </Stagger>
      )}
      <WorkflowFormDialog open={!!picked} onOpenChange={(open) => !open && setPicked(undefined)} templateKey={picked} />
    </div>
  );
}
