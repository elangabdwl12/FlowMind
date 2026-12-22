import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import type { RunDetail, RunStep } from '@/lib/types';
import { harbor, maya, mockApi, renderApp, sortMessages } from '@/test/utils';
import { atFrame, canvasStates } from './run-view';

const step = (nodeId: string, order: number, over: Partial<RunStep> = {}): RunStep => ({
  nodeId,
  order,
  status: 'SUCCEEDED',
  attempts: 1,
  simulated: false,
  aiTokens: null,
  input: {},
  output: {},
  error: null,
  startedAt: '2026-12-22T08:00:00.000Z',
  finishedAt: '2026-12-22T08:00:00.700Z',
  ...over,
});

const run: RunDetail = {
  id: 'r1',
  status: 'SUCCEEDED',
  source: 'MANUAL',
  error: null,
  createdAt: '2026-12-22T08:00:00.000Z',
  startedAt: '2026-12-22T08:00:00.000Z',
  finishedAt: '2026-12-22T08:00:02.600Z',
  workflow: { id: 'wf1', name: sortMessages.name, trigger: 'WEBHOOK' },
  startedBy: { id: 'u1', name: maya.name },
  canRun: true,
  graph: sortMessages.graph,
  input: { message: 'Help' },
  testFailure: null,
  nextAttemptAt: null,
  steps: [
    step('trigger', 0, { output: { message: 'Help' } }),
    step('urgent', 1, { output: { result: 'yes' } }),
    step('alert', 2, { simulated: true, attempts: 2, output: { sent: true } }),
  ],
};

function setup(route: string, extra = {}) {
  const fetchMock = mockApi({
    'GET /auth/me': { body: maya },
    'GET /workspaces': { body: [harbor('OWNER')] },
    'GET /workspaces/w1/workflows': { body: [sortMessages] },
    'GET /workspaces/w1/workflows/wf1': { body: sortMessages },
    'GET /workspaces/w1/runs': { body: { items: [run], hasMore: false } },
    'GET /workspaces/w1/runs/r1': { body: run },
    'GET /workspaces/w1/notifications': { body: { items: [], unread: 0 } },
    ...extra,
  });
  renderApp(<App />, { route });
  return fetchMock;
}
const bodyOf = (fetchMock: ReturnType<typeof mockApi>) =>
  JSON.parse(fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')![1]!.body as string) as unknown;

describe('Tampilan eksekusi', () => {
  it('kanvas menandai cabang yang dilalui dan yang dilewati', () => {
    expect(canvasStates(run)).toEqual({
      trigger: 'done',
      urgent: 'done',
      alert: 'done',
      inbox: 'skipped',
      e1: 'done',
      e2: 'done',
    });
  });

  it('pemutaran menampilkan langkah satu per satu tanpa membocorkan hasil akhir', () => {
    expect(atFrame(run, 0)).toMatchObject({ status: 'RUNNING', steps: [{ nodeId: 'trigger', status: 'RUNNING' }] });
    expect(atFrame(run, 3).steps.map((s) => s.status)).toEqual(['SUCCEEDED', 'SUCCEEDED']);
    expect(atFrame(run, 5)).toBe(run);
  });
});

describe('Grafik dashboard', () => {
  // Recharts besar: dimuat dulu agar waktu muatnya tidak memakan batas tunggu test di komputer yang sibuk.
  beforeAll(() => import('@/features/dashboard/run-charts'), 60_000);
  afterEach(() => vi.unstubAllGlobals());

  const stats = {
    days: [
      { date: '2026-12-21', succeeded: 0, failed: 0 },
      { date: '2026-12-22', succeeded: 9, failed: 1 },
    ],
    totals: { succeeded: 9, failed: 1, averageMs: 2600 },
    workflows: [{ id: 'wf1', name: sortMessages.name, succeeded: 9, failed: 1 }],
    ai: { days: [{ date: '2026-12-22', steps: 12, tokens: 3400 }], last24h: 12, limit: 200 },
  };

  it('menampilkan tingkat keberhasilan dan tabel untuk pembaca layar', async () => {
    setup('/', { 'GET /workspaces/w1/runs/stats': { body: stats } });
    expect(await screen.findByRole('region', { name: 'Success rate' })).toHaveTextContent('90%');
    expect(screen.getByRole('row', { name: 'Dec 22 9 1' })).toBeInTheDocument();
    const ai = screen.getByRole('region', { name: 'AI usage' });
    expect(ai).toHaveTextContent('12AI steps, 3,400 tokens in total');
    expect(ai).toHaveTextContent('12 of 200');
    expect(screen.getByRole('link', { name: /Sort contact form messages.*10 runs/ })).toBeInTheDocument();
  });

  it('tanpa eksekusi menampilkan ajakan, bukan grafik kosong', async () => {
    const empty = {
      days: [],
      totals: { succeeded: 0, failed: 0, averageMs: null },
      workflows: [],
      ai: { days: [], last24h: 0, limit: 200 },
    };
    setup('/', { 'GET /workspaces/w1/runs/stats': { body: empty } });
    expect(await screen.findByText('No runs in the last 14 days')).toBeInTheDocument();
  });
});

describe('Runs', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('daftar menampilkan durasi, dan filter mengirim status ke server', async () => {
    const fetchMock = setup('/runs');
    const list = await screen.findByRole('list', { name: 'Runs' });
    expect(within(list).getByText('2.6 sec')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Failed' }));
    await vi.waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('status=FAILED'))).toBe(true),
    );
  });

  it('filter berasal dari alamat halaman dan tetap ada saat kembali dari detail', async () => {
    const fetchMock = setup('/runs?source=WEBHOOK&days=7&status=asal');
    const list = await screen.findByRole('list', { name: 'Runs' });
    const url = fetchMock.mock.calls.map(([u]) => String(u)).find((u) => u.includes('/runs?'))!;
    expect(url).toMatch(/source=WEBHOOK&since=\d{4}/);
    expect(url).not.toContain('status');
    await userEvent.click(within(list).getByRole('link'));
    await screen.findByRole('region', { name: 'Step history' });
    await userEvent.click(within(screen.getByRole('main')).getByRole('link', { name: 'Runs' }));
    expect(await screen.findByLabelText('Filter by how it started')).toHaveValue('WEBHOOK');
  });

  it('detail menandai langkah simulasi dan jumlah percobaan', async () => {
    setup('/runs/r1');
    expect(await screen.findByRole('status')).toHaveTextContent('Succeeded in 2.6 sec');
    const steps = screen.getByRole('region', { name: 'Step history' });
    expect(within(steps).getAllByRole('listitem')).toHaveLength(3);
    expect(within(steps).getAllByText('Simulated')).toHaveLength(1);
    expect(within(steps).getByText(/2 attempts/)).toBeInTheDocument();
  });

  it('"Run again" memakai masukan yang sama', async () => {
    const fetchMock = setup('/runs/r1', { 'POST /workspaces/w1/workflows/wf1/runs': { status: 201, body: run } });
    await userEvent.click(await screen.findByRole('button', { name: 'Run again' }));
    expect(bodyOf(fetchMock)).toEqual({ data: { message: 'Help' } });
  });

  it('menjalankan workflow dari halamannya', async () => {
    const fetchMock = setup('/workflows/wf1', {
      'POST /workspaces/w1/workflows/wf1/runs': { status: 201, body: run },
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Run' }));
    const message = await screen.findByLabelText('Test message');
    await userEvent.clear(message);
    await userEvent.type(message, 'Order is late');
    await userEvent.selectOptions(screen.getByLabelText('Test a failure'), 'ONCE');
    await userEvent.click(screen.getByRole('button', { name: 'Start run' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Succeeded');
    expect(bodyOf(fetchMock)).toEqual({ message: 'Order is late', testFailure: 'ONCE' });
  });

  it('menutup lonceng menandai pemberitahuan sudah dibaca', async () => {
    const item = { id: 'n1', title: 'Triage', body: 'Hi', runId: 'r1', readAt: null, createdAt: run.createdAt };
    const fetchMock = setup('/runs', {
      'GET /workspaces/w1/notifications': { body: { items: [item], unread: 1 } },
      'POST /workspaces/w1/notifications/read': { status: 204 },
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }));
    expect(await screen.findByRole('menuitem', { name: /Triage/ })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await vi.waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/notifications/read'))).toBe(true),
    );
  });
});
