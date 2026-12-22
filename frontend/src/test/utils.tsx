import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { AuthProvider } from '@/context/auth';
import { WorkspaceProvider } from '@/context/workspace';
import type { NodeType, WorkflowGraph } from '@/lib/types';

type Handler = (init?: RequestInit) => { status?: number; body?: unknown };

/**
 * Ganti fetch dengan respons palsu berdasarkan "METHOD /path".
 * Path yang tidak terdaftar menjawab 404 agar test gagal dengan jelas.
 */
export function mockApi(routes: Record<string, Handler | { status?: number; body?: unknown }>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const key = `${init?.method ?? 'GET'} ${url.pathname.replace(/^\/api/, '')}`;
    const route = routes[key];
    const result =
      typeof route === 'function' ? route(init) : (route ?? { status: 404, body: { message: `No mock: ${key}` } });
    const status = result.status ?? 200;
    return new Response(status === 204 ? null : JSON.stringify(result.body ?? null), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

export function renderApp(ui: React.ReactElement, { route = '/' } = {}) {
  // staleTime sama dengan main.tsx, agar masalah cache antar halaman ikut terlihat di test.
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>
        <AuthProvider>
          <WorkspaceProvider>{ui}</WorkspaceProvider>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

export const maya = {
  id: 'u1',
  name: 'Maya Hartono',
  email: 'maya@harbor.test',
  avatarUrl: null,
  createdAt: '2026-12-01',
};
export const raka = {
  id: 'u2',
  name: 'Raka Wijaya',
  email: 'raka@harbor.test',
  avatarUrl: null,
  createdAt: '2026-12-01',
};
export const harbor = (role: 'OWNER' | 'ADMIN' | 'MEMBER') => ({
  id: 'w1',
  name: 'Harbor Studio',
  slug: 'harbor-studio',
  createdAt: '2026-12-01',
  role,
  memberCount: 2,
});
export const members = [
  { id: 'm1', role: 'OWNER', joinedAt: '2026-12-01', user: maya },
  { id: 'm2', role: 'MEMBER', joinedAt: '2026-12-02', user: raka },
];

/** Workflow contoh: webhook → kondisi → Discord (yes) atau notifikasi (no). */
export const sortMessages = {
  id: 'wf1',
  name: 'Sort contact form messages',
  description: 'Urgent messages go straight to Discord.',
  status: 'DRAFT' as const,
  trigger: 'WEBHOOK' as const,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-02T00:00:00Z',
  createdBy: { id: 'u1', name: 'Maya Hartono' },
  steps: ['trigger.webhook', 'logic.condition', 'action.discord', 'action.notify'] as NodeType[],
  canManage: true,
  draftRevision: 3,
  publishedRevision: null as number | null,
  nextRunAt: null as string | null,
  webhookPath: '/api/hooks/wf1/token' as string | null,
  graph: {
    nodes: [
      { id: 'trigger', type: 'trigger.webhook', name: 'Form submitted', config: {}, position: { x: 0, y: 0 } },
      {
        id: 'urgent',
        type: 'logic.condition',
        name: 'Is it urgent?',
        config: { field: 'message', operator: 'contains', value: 'urgent' },
        position: { x: 0, y: 140 },
      },
      {
        id: 'alert',
        type: 'action.discord',
        name: 'Alert the team',
        config: { message: 'Urgent: {{message}}' },
        position: { x: -140, y: 280 },
      },
      { id: 'inbox', type: 'action.notify', name: 'Add to inbox', config: {}, position: { x: 140, y: 280 } },
    ],
    edges: [
      { id: 'e1', source: 'trigger', target: 'urgent' },
      { id: 'e2', source: 'urgent', target: 'alert', branch: 'yes' },
      { id: 'e3', source: 'urgent', target: 'inbox', branch: 'no' },
    ],
  } as WorkflowGraph,
};

export const digest = {
  ...sortMessages,
  id: 'wf2',
  name: 'Daily sales digest',
  description: null,
  trigger: 'SCHEDULE' as const,
  steps: ['trigger.schedule', 'ai.summarize'] as NodeType[],
  canManage: false,
};

export const discord = {
  id: 'c1',
  type: 'DISCORD' as const,
  name: '#support',
  hint: 'discord.com …9012',
  origin: null,
  createdAt: '2026-12-02T00:00:00Z',
  createdBy: { id: 'u1', name: 'Maya Hartono' },
  usedBy: 1,
};
