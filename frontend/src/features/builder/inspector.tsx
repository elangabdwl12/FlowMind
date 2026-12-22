import { useRef, useState } from 'react';
import { FlaskConical, Trash2, TriangleAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { ConnectionField } from '@/features/connections/connection-field';
import { StepIcon } from '@/features/workflows/step-icons';
import { KIND_CLASS, KIND_LABEL, STEP_META, stepName } from '@/features/workflows/step-meta';
import { WebhookAddress } from '@/features/workflows/webhook-address';
import { t } from '@/lib/i18n';
import type { NodeType, WorkflowDetail, WorkflowGraph, WorkflowNode } from '@/lib/types';
import type { Selection } from './builder-canvas';
import {
  availableFields,
  changeTrigger,
  isSimulatedAction,
  isSimulatedAi,
  isTrigger,
  stepProblem,
  updateStep,
} from './edit-graph';
import { STEP_FIELDS, STEP_HELP, type StepField } from './step-fields';

const TRIGGERS: NodeType[] = ['trigger.manual', 'trigger.webhook', 'trigger.schedule'];

/** Panel kanan: pengaturan langkah atau sambungan yang terpilih. */
export function Inspector({
  workflow,
  graph,
  selection,
  onChange,
  onDelete,
}: {
  workflow: WorkflowDetail;
  graph: WorkflowGraph;
  selection: Selection;
  /** key sama = digabung menjadi satu langkah urungkan. */
  onChange: (graph: WorkflowGraph, key?: string) => void;
  onDelete: () => void;
}) {
  const step = graph.nodes.find((n) => n.id === selection?.id);
  if (step)
    return (
      <StepSettings
        key={step.id}
        workflow={workflow}
        graph={graph}
        step={step}
        onChange={onChange}
        onDelete={onDelete}
      />
    );

  const edge = graph.edges.find((e) => e.id === selection?.id);
  if (edge) {
    const name = (id: string) => graph.nodes.find((n) => n.id === id)?.name ?? '';
    return (
      <div>
        <h2 className="font-bold tracking-tight">{t('Connection')}</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">
          {t('From {source} to {target}', { source: name(edge.source), target: name(edge.target) })}
        </p>
        <Button variant="danger" className="mt-5" onClick={onDelete}>
          <Trash2 /> {t('Delete connection')}
        </Button>
      </div>
    );
  }
  return (
    <div>
      <h2 className="font-bold tracking-tight">{t('Select a step to change it')}</h2>
      <p className="mt-1.5 text-[13px] text-muted-foreground">
        {t(
          'Drag from the dot under a step to the next step to connect them. Press Delete to remove what you selected.',
        )}
      </p>
    </div>
  );
}

function StepSettings({
  workflow,
  graph,
  step,
  onChange,
  onDelete,
}: {
  workflow: WorkflowDetail;
  graph: WorkflowGraph;
  step: WorkflowNode;
  onChange: (graph: WorkflowGraph, key?: string) => void;
  onDelete: () => void;
}) {
  const { kind } = STEP_META[step.type];
  const problem = stepProblem(graph, step);
  const trigger = isTrigger(step.type);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <StepIcon type={step.type} />
        <div>
          <Badge className={KIND_CLASS[kind]}>{t(KIND_LABEL[kind])}</Badge>
          <p className="mt-1.5 text-[13px] text-muted-foreground">{t(STEP_HELP[step.type])}</p>
        </div>
      </div>
      {problem && (
        <p className="flex gap-2 rounded-xl bg-trigger-soft p-3 text-[13px] text-trigger">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {t(problem)}
        </p>
      )}
      {trigger && (
        <Field label={t('Starts with')} htmlFor="step-trigger">
          <Select
            id="step-trigger"
            className="h-11"
            value={step.type}
            onChange={(e) => {
              const type = e.target.value as NodeType;
              onChange(changeTrigger(graph, step.id, type, STEP_META[type].label));
            }}
          >
            {TRIGGERS.map((type) => (
              <option key={type} value={type}>
                {t(STEP_META[type].label)}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {/* key: nama ikut berganti saat jenis pemicu atau bahasa diganti, atau perubahan diurungkan. */}
      <NameField
        key={stepName(step.name)}
        name={stepName(step.name)}
        onChange={(name) => onChange(updateStep(graph, step.id, { name }))}
      />
      {STEP_FIELDS[step.type].map((field) => (
        <ConfigField
          key={field.key}
          field={field}
          value={step.config[field.key] ?? ''}
          choices={field.kind === 'field' || field.template ? availableFields(graph, step.id) : []}
          onChange={(value) =>
            onChange(
              updateStep(graph, step.id, { config: { ...step.config, [field.key]: value } }),
              `${step.id}:${field.key}`,
            )
          }
        />
      ))}
      {step.type === 'trigger.webhook' && workflow.webhookPath && <WebhookAddress path={workflow.webhookPath} />}
      {!problem && (isSimulatedAction(step) || isSimulatedAi(step)) && (
        <p className="flex gap-2 rounded-xl bg-muted p-3 text-[13px] text-muted-foreground">
          <FlaskConical className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t(
            isSimulatedAi(step)
              ? 'Simple word rules stand in for the AI until you choose one.'
              : 'Tests simulate this step until it has an address or connection.',
          )}
        </p>
      )}
      {!trigger && (
        <Button variant="danger" className="self-start" onClick={onDelete}>
          <Trash2 /> {t('Delete step')}
        </Button>
      )}
    </div>
  );
}

/** Nama baru dipakai saat selesai mengetik. Nama kosong dikembalikan ke nama sebelumnya. */
function NameField({ name, onChange }: { name: string; onChange: (name: string) => void }) {
  const [draft, setDraft] = useState(name);
  const finish = () => {
    const next = draft.trim();
    if (!next) setDraft(name);
    else if (next !== name) onChange(next);
  };
  return (
    <Field label={t('Step name')} htmlFor="step-name">
      <Input
        id="step-name"
        maxLength={60}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={finish}
        onKeyDown={(e) => e.key === 'Enter' && finish()}
      />
    </Field>
  );
}

function ConfigField({
  field,
  value,
  choices,
  onChange,
}: {
  field: StepField;
  value: string;
  choices: string[];
  onChange: (value: string) => void;
}) {
  const id = `step-${field.key}`;
  const props = {
    id,
    value,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      onChange(e.target.value),
  };
  const control = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  /** Sisipkan {{nama}} di posisi kursor. */
  const insert = (name: string) => {
    const at = control.current?.selectionStart ?? value.length;
    const token = `{{${name}}}`;
    onChange((value.slice(0, at) + token + value.slice(control.current?.selectionEnd ?? at)).slice(0, field.max));
    requestAnimationFrame(() => {
      control.current?.focus();
      control.current?.setSelectionRange(at + token.length, at + token.length);
    });
  };

  if (field.connectionTypes) return <ConnectionField field={field} types={field.connectionTypes} {...props} />;

  // Nilai tersimpan yang sudah tidak tersedia tetap ditampilkan, agar tidak hilang diam-diam.
  const options =
    field.kind === 'field'
      ? [...new Set(value ? [...choices, value] : choices)].map((v) => ({ value: v, label: v }))
      : field.options?.map((o) => ({ value: o.value, label: o.label ? t(o.label) : o.value }));

  return (
    <Field label={t(field.label)} htmlFor={id} hint={field.hint && t(field.hint)}>
      {options ? (
        <Select {...props} className="h-11">
          {!value && <option value="">{t('Choose...')}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      ) : field.kind === 'textarea' ? (
        <Textarea {...props} ref={control} rows={4} maxLength={field.max} />
      ) : (
        <Input
          {...props}
          ref={control}
          type={field.kind === 'time' ? 'time' : 'text'}
          maxLength={field.max}
          placeholder={field.placeholder}
        />
      )}
      {field.template && choices.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('Insert data')}>
          {choices.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => insert(name)}
              className="rounded-full bg-primary-soft px-2.5 py-1 font-mono text-xs font-semibold text-primary-strong transition-transform duration-200 hover:-translate-y-0.5 active:scale-95"
            >
              + {name}
            </button>
          ))}
        </div>
      )}
    </Field>
  );
}
