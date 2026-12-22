import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import type { WorkflowGraph } from '@/lib/types';
import { discord, harbor, maya, mockApi, renderApp, sortMessages } from '@/test/utils';

type Saved = WorkflowGraph & { revision: number };
const published: { revision: number; timeZone: string }[] = [];

function setup({ canManage = true, conflict = false, route = '/workflows/wf1/builder' } = {}) {
  const saves: Saved[] = [];
  mockApi({
    'GET /auth/me': { body: maya },
    'GET /workspaces': { body: [harbor('OWNER')] },
    'GET /workspaces/w1/workflows': { body: [sortMessages] },
    'GET /workspaces/w1/workflows/wf1': { body: { ...sortMessages, canManage } },
    'GET /workspaces/w1/connections': { body: [discord] },
    'POST /workspaces/w1/workflows/wf1/publish': (init) => {
      published.push(JSON.parse(String(init?.body)));
      return { body: { ...sortMessages, status: 'ACTIVE', draftRevision: 4, publishedRevision: 4 } };
    },
    'GET /workspaces/w1/notifications': { body: { items: [], unread: 0 } },
    'PUT /workspaces/w1/workflows/wf1/graph': (init) => {
      const saved = JSON.parse(String(init?.body)) as Saved;
      saves.push(saved);
      if (conflict) return { status: 409, body: { message: 'This workflow was changed somewhere else' } };
      return { body: { ...sortMessages, graph: saved, draftRevision: saved.revision + 1 } };
    },
  });
  renderApp(<App />, { route });
  return saves;
}

const palette = () => screen.findByRole('region', { name: 'Add a step' });

describe('Builder', () => {
  // Halaman ini paling besar; dimuat dulu agar komputer yang sibuk tidak menghabiskan batas waktu test pertama.
  beforeAll(() => import('./builder-page'), 60_000);

  it('menambah langkah, mengaturnya, lalu tersimpan sendiri dengan revisi yang berlanjut', async () => {
    const saves = setup();
    await userEvent.click(within(await palette()).getByRole('button', { name: 'Condition' }));
    const panel = screen.getByRole('complementary', { name: 'Details' });
    expect(within(panel).getByText('This step is not set up yet')).toBeInTheDocument();
    await waitFor(() => expect(saves).toHaveLength(1), { timeout: 10_000 });
    expect(saves[0]).toMatchObject({ revision: 3 });

    await userEvent.selectOptions(within(panel).getByLabelText('Field to check'), 'message');
    await userEvent.type(within(panel).getByLabelText('Value'), 'help');
    await waitFor(
      () => expect(saves.at(-1)?.nodes.at(-1)?.config).toEqual({ field: 'message', operator: 'equals', value: 'help' }),
      { timeout: 10_000 },
    );
    expect(saves.at(-1)?.revision).toBe(2 + saves.length);
    expect(await screen.findByText('Saved')).toBeInTheDocument();
  });

  it('terbuka juga dari halaman workflow, saat datanya masih baru di cache', async () => {
    setup({ route: '/workflows/wf1' });
    await userEvent.click(await screen.findByRole('link', { name: 'Open builder' }));
    expect(await palette()).toBeInTheDocument();
  });

  it('langkah yang belum diatur menahan pengujian, dan urungkan menghapusnya', async () => {
    setup();
    await userEvent.click(within(await palette()).getByRole('button', { name: 'Condition' }));
    await userEvent.click(screen.getByRole('button', { name: 'Test workflow' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.queryByLabelText('Field to check')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Test workflow' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('terbit hanya setelah aksinya punya koneksi, dengan revisi yang baru disimpan', async () => {
    const saves = setup();
    await palette();
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));
    // Langkah Discord terpilih sendiri, lalu data bisa disisipkan ke pesannya.
    const panel = screen.getByRole('complementary', { name: 'Details' });
    await userEvent.selectOptions(await within(panel).findByLabelText('Send to'), discord.name);
    await userEvent.click(within(panel).getByRole('button', { name: '+ message' }));
    expect(published).toHaveLength(0);

    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));
    expect(await screen.findByRole('button', { name: 'Pause' }, { timeout: 10_000 })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('button', { name: /Publish/ })).not.toBeInTheDocument());
    const { config } = saves.at(-1)!.nodes.find((n) => n.type === 'action.discord')!;
    expect(config.connection).toBe(discord.id);
    expect(config.message).toMatch(/\{\{message\}\}.*\{\{message\}\}/);
    expect(published).toEqual([{ revision: saves.at(-1)!.revision + 1, timeZone: expect.any(String) as string }]);
  });

  it('perubahan orang lain tidak ditimpa', async () => {
    const saves = setup({ conflict: true });
    await userEvent.click(within(await palette()).getByRole('button', { name: 'In-app notification' }));
    expect(await screen.findByRole('button', { name: 'Load their version' }, { timeout: 10_000 })).toBeInTheDocument();
    expect(saves).toHaveLength(1);
  });

  it('yang tidak berhak mengubah hanya diarahkan ke halaman workflow', async () => {
    setup({ canManage: false });
    expect(await screen.findByText('You can only view this workflow')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Add a step' })).not.toBeInTheDocument();
  });
});
