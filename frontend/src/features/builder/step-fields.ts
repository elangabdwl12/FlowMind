import type { TextKey } from '@/lib/i18n';
import type { ConnectionType, NodeType } from '@/lib/types';

export interface StepField {
  key: string;
  label: TextKey;
  /** "field" = pilihan dari hasil langkah-langkah sebelumnya. */
  kind: 'text' | 'textarea' | 'time' | 'select' | 'field' | 'connection';
  connectionTypes?: ConnectionType[];
  /** Tulisan pilihan kosong. Bawaannya "Pilih..." atau "Tidak ada". */
  emptyLabel?: TextKey;
  /** Teksnya boleh berisi {{nama}} yang diganti data dari langkah sebelumnya. */
  template?: boolean;
  options?: { value: string; label?: TextKey }[];
  hint?: TextKey;
  placeholder?: string;
  required?: boolean;
  /** Harus terisi sebelum terbit. Tanpa ini langkahnya masih bisa diuji sebagai simulasi. */
  toPublish?: boolean;
  max: number;
}

const instructions: StepField = { key: 'instructions', label: 'Instructions', kind: 'textarea', max: 1000 };

const aiConnection: StepField = {
  key: 'connection',
  label: 'AI',
  kind: 'connection',
  connectionTypes: ['GEMINI', 'CLAUDE'],
  emptyLabel: 'Simulation (no AI)',
  max: 40,
};

const messageFields = (type: ConnectionType): StepField[] => [
  { key: 'connection', label: 'Send to', kind: 'connection', connectionTypes: [type], toPublish: true, max: 40 },
  { key: 'message', label: 'Message', kind: 'textarea', template: true, required: true, max: 1000 },
];

/** Isian panel pengaturan per jenis langkah. Pasangannya di backend: src/workflows/step-config.ts. */
export const STEP_FIELDS: Record<NodeType, StepField[]> = {
  'trigger.manual': [],
  'trigger.webhook': [
    {
      key: 'fields',
      label: 'Extra fields you will send',
      kind: 'text',
      hint: 'Separate with commas. The message field is always there.',
      placeholder: 'name, email',
      max: 200,
    },
  ],
  'trigger.schedule': [{ key: 'time', label: 'Run at', kind: 'time', required: true, max: 5 }],
  'ai.classify': [aiConnection, instructions],
  'ai.extract': [
    aiConnection,
    {
      key: 'output',
      label: 'Output fields',
      kind: 'text',
      hint: 'Separate with commas, for example: company, phone, orderNumber',
      required: true,
      max: 200,
    },
    instructions,
  ],
  'ai.summarize': [aiConnection, instructions],
  'logic.condition': [
    {
      key: 'field',
      label: 'Field to check',
      kind: 'field',
      hint: 'Fields come from the steps before this one.',
      required: true,
      max: 200,
    },
    {
      key: 'operator',
      label: 'Operator',
      kind: 'select',
      options: [
        { value: 'equals', label: 'is' },
        { value: 'not_equals', label: 'is not' },
        { value: 'contains', label: 'contains' },
        { value: 'greater_than', label: 'is greater than' },
        { value: 'less_than', label: 'is less than' },
      ],
      required: true,
      max: 20,
    },
    { key: 'value', label: 'Value', kind: 'text', placeholder: 'high', required: true, max: 200 },
  ],
  'action.http': [
    {
      key: 'method',
      label: 'Method',
      kind: 'select',
      options: [{ value: 'GET' }, { value: 'POST' }],
      required: true,
      max: 6,
    },
    {
      key: 'url',
      label: 'Address',
      kind: 'text',
      hint: 'POST sends all the data from earlier steps as JSON.',
      placeholder: 'https://api.example.com/orders',
      template: true,
      toPublish: true,
      max: 1000,
    },
    { key: 'connection', label: 'API key (optional)', kind: 'connection', connectionTypes: ['HTTP'], max: 40 },
  ],
  'action.discord': messageFields('DISCORD'),
  'action.telegram': messageFields('TELEGRAM'),
  'action.notify': [],
};

export const STEP_HELP: Record<NodeType, TextKey> = {
  'trigger.manual': 'You start it by hand and give it a message.',
  'trigger.webhook': 'Starts when another app sends data to its address.',
  'trigger.schedule': 'Starts every day at this time, in your time zone.',
  'ai.classify': 'Reads the message and gives a summary, a category, and an urgency.',
  'ai.extract': 'Picks the details you name out of the message.',
  'ai.summarize': 'Turns a long text into a short one.',
  'logic.condition': 'Chooses the Yes or No path.',
  'action.http': 'Gets data from another app or sends data to it.',
  'action.discord': 'Posts a message to a Discord channel.',
  'action.telegram': 'Sends a message to a Telegram chat, group, or channel.',
  'action.notify': 'Notifies everyone in the workspace.',
};
