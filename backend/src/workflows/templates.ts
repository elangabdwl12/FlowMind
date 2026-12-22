import type { NodeType, WorkflowEdge, WorkflowGraph, WorkflowNode } from './graph.js';

export interface WorkflowTemplate {
  key: string;
  name: string;
  description: string;
  graph: WorkflowGraph;
}

const COLUMN = 280;
const ROW = 140;

/** node('a', 'ai.classify', 'Read and classify', [kolom, baris], config) */
const node = (
  id: string,
  type: NodeType,
  name: string,
  [col, row]: [number, number],
  config: Record<string, string> = {},
): WorkflowNode => ({ id, type, name, config, position: { x: col * COLUMN, y: row * ROW } });

const edge = (source: string, target: string, branch?: 'yes' | 'no'): WorkflowEdge => ({
  id: `${source}-${target}`,
  source,
  target,
  ...(branch && { branch }),
});

/** Titik awal workflow kosong: hanya pemicu manual. */
export const BLANK_GRAPH: WorkflowGraph = {
  nodes: [node('trigger', 'trigger.manual', 'Start manually', [1, 0])],
  edges: [],
};

export const TEMPLATES: WorkflowTemplate[] = [
  {
    key: 'sort-contact-messages',
    name: 'Sort contact form messages',
    description: 'Classify each message and alert the team when it is urgent.',
    graph: {
      nodes: [
        node('trigger', 'trigger.webhook', 'Form submitted', [1, 0]),
        node('classify', 'ai.classify', 'Read and classify', [1, 1], {
          instructions: 'Summarize the message in one sentence. Pick a category and decide how urgent it is.',
          output: 'summary, category, urgency',
        }),
        node('urgent', 'logic.condition', 'Is it urgent?', [1, 2], {
          field: 'urgency',
          operator: 'equals',
          value: 'high',
        }),
        node('alert', 'action.discord', 'Alert the team', [0.5, 3], { message: 'Urgent: {{summary}}' }),
        node('inbox', 'action.notify', 'Add to inbox', [1.5, 3]),
      ],
      edges: [
        edge('trigger', 'classify'),
        edge('classify', 'urgent'),
        edge('urgent', 'alert', 'yes'),
        edge('urgent', 'inbox', 'no'),
      ],
    },
  },
  {
    key: 'daily-news-digest',
    name: 'Daily news digest',
    description: 'Fetch data every morning, summarize it and post it to Discord.',
    graph: {
      nodes: [
        node('trigger', 'trigger.schedule', 'Every day at 08:00', [1, 0], { time: '08:00' }),
        node('fetch', 'action.http', 'Get the latest news', [1, 1], { method: 'GET' }),
        node('summarize', 'ai.summarize', 'Summarize', [1, 2], { instructions: 'Write three short bullet points.' }),
        node('post', 'action.discord', 'Post to Discord', [1, 3], { message: '{{summary}}' }),
      ],
      edges: [edge('trigger', 'fetch'), edge('fetch', 'summarize'), edge('summarize', 'post')],
    },
  },
  {
    key: 'emails-to-records',
    name: 'Turn emails into records',
    description: 'Extract company, phone and order number, then send them to your API.',
    graph: {
      nodes: [
        node('trigger', 'trigger.webhook', 'Email received', [1, 0]),
        node('extract', 'ai.extract', 'Extract details', [1, 1], { output: 'company, phone, orderNumber' }),
        node('save', 'action.http', 'Create the record', [1, 2], { method: 'POST' }),
      ],
      edges: [edge('trigger', 'extract'), edge('extract', 'save')],
    },
  },
  {
    key: 'summarize-notes',
    name: 'Summarize meeting notes',
    description: 'Paste your notes and get a short summary in your inbox.',
    graph: {
      nodes: [
        node('trigger', 'trigger.manual', 'Paste notes', [1, 0]),
        node('summarize', 'ai.summarize', 'Summarize', [1, 1], { instructions: 'List decisions and action items.' }),
        node('notify', 'action.notify', 'Add to inbox', [1, 2]),
      ],
      edges: [edge('trigger', 'summarize'), edge('summarize', 'notify')],
    },
  },
];

export const TEMPLATE_KEYS = TEMPLATES.map((t) => t.key);
