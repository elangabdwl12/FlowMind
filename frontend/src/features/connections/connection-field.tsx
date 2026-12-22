import { Link } from 'react-router';
import { Plus } from 'lucide-react';
import { Field, Select } from '@/components/ui/input';
import type { StepField } from '@/features/builder/step-fields';
import { t } from '@/lib/i18n';
import type { ConnectionType } from '@/lib/types';
import { useConnections } from './queries';

/** Pilihan koneksi di panel pengaturan langkah. */
export function ConnectionField({
  field,
  types,
  id,
  value,
  onChange,
}: {
  field: StepField;
  types: ConnectionType[];
  id: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
}) {
  const connections = useConnections();
  const choices = connections.data?.filter((c) => types.includes(c.type)) ?? [];
  const missing = !!value && !!connections.data && !choices.some((c) => c.id === value);

  return (
    <Field
      label={t(field.label)}
      htmlFor={id}
      error={missing ? t('The connection used by this step no longer exists') : undefined}
    >
      <Select id={id} value={missing ? '' : value} onChange={onChange} className="h-11" aria-invalid={missing}>
        <option value="">{t(field.emptyLabel ?? (field.toPublish ? 'Choose...' : 'None'))}</option>
        {choices.map((c) => (
          <option key={c.id} value={c.id}>
            {c.origin ? `${c.name} (${new URL(c.origin).host})` : c.name}
          </option>
        ))}
      </Select>
      <Link
        to="/connections"
        className="inline-flex items-center gap-1 self-start text-[13px] font-semibold text-primary hover:underline"
      >
        <Plus className="size-3.5" /> {t('Add a connection')}
      </Link>
    </Field>
  );
}
