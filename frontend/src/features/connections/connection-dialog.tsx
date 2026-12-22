import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AnimatePresence, motion } from 'motion/react';
import { Lock, Search, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { FormError } from '@/components/auth/auth-layout';
import { EASE } from '@/components/motion';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/input';
import { t, type TextKey } from '@/lib/i18n';
import type { ConnectionType } from '@/lib/types';
import { cn } from '@/lib/utils';
import { AI_MODELS, CONNECTION_META } from './connection-meta';
import { useConnectionMutations } from './queries';

const name = z.string().trim().min(2, 'Name must be at least 2 characters').max(60);
const aiSchema = z.object({
  name,
  apiKey: z
    .string()
    .trim()
    .regex(/^[\w.-]{20,300}$/, 'Paste the full API key'),
  model: z.string(),
});
const schemas = {
  GEMINI: aiSchema,
  CLAUDE: aiSchema,
  DISCORD: z.object({
    name,
    webhookUrl: z
      .string()
      .trim()
      .regex(
        /^https:\/\/(\w+\.)?discord(app)?\.com\/api\/(v\d+\/)?webhooks\/\d+\/[\w-]+$/,
        'Paste the full Discord webhook URL',
      ),
  }),
  TELEGRAM: z.object({
    name,
    botToken: z
      .string()
      .trim()
      .regex(/^\d{5,20}:[\w-]{20,100}$/, 'Paste the full bot token from BotFather'),
    chatId: z
      .string()
      .trim()
      .regex(/^(-?\d{1,20}|@[a-z]\w{3,31})$/i, 'Enter a chat ID such as 123456789 or @channelname'),
  }),
  HTTP: z.object({
    name,
    address: z
      .string()
      .trim()
      .regex(/^https:\/\/\S+/i, 'Enter an address that starts with https://'),
    header: z
      .string()
      .trim()
      .regex(/^[a-z][a-z0-9-]*$/i, 'Enter a header name such as Authorization or X-API-Key'),
    key: z.string().trim().min(4, 'Enter the key or token'),
  }),
};

const TYPES = Object.keys(CONNECTION_META) as ConnectionType[];
const STEPS: Record<ConnectionType, TextKey[]> = {
  DISCORD: [
    'In Discord, open the channel settings (the gear next to its name).',
    'Choose Integrations, then Webhooks, then New Webhook.',
    'Press Copy Webhook URL and paste it below.',
  ],
  TELEGRAM: [
    'In Telegram, open @BotFather, send /newbot, and follow its questions.',
    'Copy the token it gives you and paste it below.',
    'Open the t.me link of your new bot (not BotFather) and press Start. Then press Find my chat here and the number is filled in for you.',
  ],
  GEMINI: [
    'Open Google AI Studio (aistudio.google.com) and sign in.',
    'Choose Get API key, then create a key.',
    'Copy the key and paste it below.',
  ],
  CLAUDE: [
    'Open the Claude Console (platform.claude.com) and sign in.',
    'Add credit under Billing, then create a key under API keys.',
    'Copy the key and paste it below.',
  ],
  HTTP: [],
};
const NAME_EXAMPLE: Record<ConnectionType, string> = {
  DISCORD: '#support',
  TELEGRAM: 'My phone',
  GEMINI: 'Gemini',
  CLAUDE: 'Claude',
  HTTP: 'Orders API',
};

export function ConnectionDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [type, setType] = useState<ConnectionType>('TELEGRAM');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t('New connection')}
        description={t('Everyone in the workspace can use it in their workflows.')}
        className="max-w-lg"
      >
        <fieldset className="mb-4 grid gap-2 sm:grid-cols-3">
          <legend className="sr-only">{t('Connect to')}</legend>
          {TYPES.map((value) => {
            const { label, help, icon: Icon, tone } = CONNECTION_META[value];
            return (
              <label
                key={value}
                className={cn(
                  'flex cursor-pointer items-center gap-2.5 rounded-xl border p-2.5 transition-colors duration-200 hover:border-primary/50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                  type === value ? 'border-primary bg-primary-soft' : 'border-border',
                )}
              >
                <input
                  type="radio"
                  name="connection-type"
                  className="sr-only"
                  checked={type === value}
                  onChange={() => setType(value)}
                />
                <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-[10px]', tone)}>
                  <Icon className="size-[18px]" />
                </span>
                <span className="leading-tight">
                  <span className="block text-[13px] font-semibold">{t(label)}</span>
                  <span className="text-xs text-muted-foreground">{t(help)}</span>
                </span>
              </label>
            );
          })}
        </fieldset>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={type}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.18, ease: EASE }}
          >
            <ConnectionForm type={type} onDone={() => onOpenChange(false)} />
          </motion.div>
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
}

type Values = Partial<
  Record<'name' | 'webhookUrl' | 'botToken' | 'chatId' | 'apiKey' | 'model' | 'address' | 'header' | 'key', string>
>;

function ConnectionForm({ type, onDone }: { type: ConnectionType; onDone: () => void }) {
  const models = AI_MODELS[type];
  const { create, findChats } = useConnectionMutations();
  const { register, handleSubmit, formState, trigger, getValues, setValue } = useForm<Values>({
    resolver: zodResolver(schemas[type] as z.ZodType<Values, Values>),
    defaultValues: type === 'HTTP' ? { header: 'Authorization' } : { model: models?.[0].id },
  });
  const field = (key: keyof Values) => ({
    id: `connection-${key}`,
    autoComplete: 'off',
    'aria-invalid': !!formState.errors[key],
    ...register(key),
  });
  const error = (key: keyof Values) => formState.errors[key]?.message;

  /** Tanyakan ke Telegram siapa yang sudah menekan Start; satu hasil langsung dipakai. */
  const findChat = async () => {
    if (!(await trigger('botToken'))) return;
    findChats.mutate(getValues('botToken')!.trim(), {
      onSuccess: (chats) => {
        if (chats.length === 1) setValue('chatId', chats[0].id, { shouldValidate: true });
        if (!chats.length) toast.error(t('No chat found yet. Press Start in your bot, then try again'));
      },
      onError: (e) => toast.error(e.message),
    });
  };

  const submit = handleSubmit((values) =>
    create.mutate(
      { type, name: '', ...values },
      {
        onSuccess: (saved) => {
          toast.success(t('"{name}" is ready to use', { name: saved.name }));
          onDone();
        },
      },
    ),
  );

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4" noValidate>
      <FormError message={create.error?.message ?? ''} />
      {STEPS[type].length > 0 && (
        <ol className="flex flex-col gap-2 rounded-xl bg-muted p-3 text-[13px]">
          {STEPS[type].map((step, i) => (
            <li key={step} className="flex gap-2.5">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
                {i + 1}
              </span>
              {t(step)}
            </li>
          ))}
        </ol>
      )}
      <Field label={t('Name')} htmlFor="connection-name" error={error('name')}>
        <Input {...field('name')} maxLength={60} placeholder={NAME_EXAMPLE[type]} />
      </Field>
      {type === 'DISCORD' && (
        <Field label={t('Webhook URL')} htmlFor="connection-webhookUrl" error={error('webhookUrl')}>
          <Input {...field('webhookUrl')} type="password" placeholder="https://discord.com/api/webhooks/..." />
        </Field>
      )}
      {type === 'TELEGRAM' && (
        <>
          <Field label={t('Bot token')} htmlFor="connection-botToken" error={error('botToken')}>
            <Input {...field('botToken')} type="password" autoComplete="new-password" placeholder="123456789:AA..." />
          </Field>
          <Field label={t('Chat ID')} htmlFor="connection-chatId" error={error('chatId')}>
            <div className="flex gap-2">
              <Input {...field('chatId')} placeholder="123456789" />
              <Button
                variant="outline"
                className="h-11 shrink-0"
                loading={findChats.isPending}
                onClick={() => void findChat()}
              >
                {!findChats.isPending && <Search />} {t('Find my chat')}
              </Button>
            </div>
            {!!findChats.data?.length && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('Chats found')}>
                {findChats.data.map((chat, i) => (
                  <motion.button
                    key={chat.id}
                    type="button"
                    initial={{ opacity: 0, scale: 0.7 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 22, delay: i * 0.05 }}
                    onClick={() => setValue('chatId', chat.id, { shouldValidate: true })}
                    className="rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary-strong"
                  >
                    {chat.name}
                  </motion.button>
                ))}
              </div>
            )}
          </Field>
        </>
      )}
      {models && (
        <>
          <Field label={t('API key')} htmlFor="connection-apiKey" error={error('apiKey')}>
            <Input {...field('apiKey')} type="password" autoComplete="new-password" />
          </Field>
          <Field label={t('Model')} htmlFor="connection-model">
            <Select {...field('model')} className="h-11">
              {models.map(({ id, name, note }) => (
                <option key={id} value={id}>
                  {name} ({t(note)})
                </option>
              ))}
            </Select>
          </Field>
          <p className="flex gap-2 rounded-xl bg-trigger-soft p-3 text-[13px] text-trigger">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {type === 'GEMINI'
              ? t(
                  'On the free tier, Google may read the messages and use them to improve its products. Use made-up data.',
                )
              : t('Every AI step is billed to your Anthropic account.')}
          </p>
        </>
      )}
      {type === 'HTTP' && (
        <>
          <Field
            label={t('Address')}
            htmlFor="connection-address"
            error={error('address')}
            hint={t('The key is only ever sent to this site.')}
          >
            <Input {...field('address')} placeholder="https://api.example.com" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('Header name')} htmlFor="connection-header" error={error('header')}>
              <Input {...field('header')} />
            </Field>
            <Field label={t('Key or token')} htmlFor="connection-key" error={error('key')}>
              <Input {...field('key')} type="password" autoComplete="new-password" placeholder="Bearer ..." />
            </Field>
          </div>
        </>
      )}
      <p className="flex gap-2 text-[13px] text-muted-foreground">
        <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {t('Stored encrypted. Nobody can see it again after you save, including you.')}
      </p>
      <div className="flex justify-end gap-2">
        <DialogClose asChild>
          <Button variant="outline">{t('Cancel')}</Button>
        </DialogClose>
        <Button type="submit" loading={create.isPending}>
          {t('Save connection')}
        </Button>
      </div>
    </form>
  );
}
