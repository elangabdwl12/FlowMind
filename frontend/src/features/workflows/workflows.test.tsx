import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import { digest, harbor, maya, mockApi, renderApp, sortMessages } from '@/test/utils';

const template = {
  key: 'summarize-notes',
  name: 'Summarize meeting notes',
  description: 'Paste your notes and get a short summary.',
  trigger: 'MANUAL',
  steps: ['trigger.manual', 'ai.summarize'],
};

function setup(route: string, extra = {}) {
  const fetchMock = mockApi({
    'GET /auth/me': { body: maya },
    'GET /workspaces': { body: [harbor('OWNER')] },
    'GET /workspaces/w1/workflows': { body: [sortMessages, digest] },
    'GET /workspaces/w1/workflows/wf1': { body: sortMessages },
    'GET /workflow-templates': { body: [template] },
    ...extra,
  });
  renderApp(<App />, { route });
  return fetchMock;
}

describe('Workflows', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('menyaring daftar menurut kata dan pemicu', async () => {
    setup('/workflows');
    const list = await screen.findByRole('list', { name: 'Workflows' });
    expect(within(list).getAllByRole('article')).toHaveLength(2);

    await userEvent.click(screen.getByRole('button', { name: 'Schedule' }));
    expect(await screen.findByRole('link', { name: 'Daily sales digest' })).toBeInTheDocument();
    await userEvent.type(screen.getByRole('searchbox', { name: 'Filter workflows' }), 'contact');
    expect(await screen.findByText('No workflow matches')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByRole('link', { name: 'Sort contact form messages' })).toBeInTheDocument();
  });

  it('menu hanya menawarkan ubah dan hapus jika diizinkan', async () => {
    setup('/workflows');
    await userEvent.click(await screen.findByRole('button', { name: 'Actions for Daily sales digest' }));
    expect(await screen.findByRole('menuitem', { name: 'Duplicate' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('memilih template mengisi nama, lalu mengirim templateKey', async () => {
    const fetchMock = setup('/workflows', {
      'POST /workspaces/w1/workflows': { status: 201, body: { ...sortMessages, name: template.name } },
    });
    await userEvent.click(await screen.findByRole('button', { name: 'New workflow' }));
    await userEvent.click(await screen.findByRole('radio', { name: template.name }));
    expect(screen.getByLabelText('Name')).toHaveValue(template.name);
    await userEvent.click(screen.getByRole('button', { name: 'Create draft' }));

    expect(await screen.findByRole('heading', { name: sortMessages.name, level: 1 })).toBeInTheDocument();
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(post![1]!.body as string)).toMatchObject({
      name: template.name,
      templateKey: template.key,
    });
  });

  it('nama kosong ditolak sebelum dikirim', async () => {
    setup('/workflows');
    await userEvent.click(await screen.findByRole('button', { name: 'New workflow' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Create draft' }));
    expect(await screen.findByText('Name must be at least 2 characters')).toBeInTheDocument();
  });

  it('workflow yang tidak ada menampilkan pesan dan jalan kembali', async () => {
    setup('/workflows/hilang', {
      'GET /workspaces/w1/workflows/hilang': { status: 404, body: { message: 'Workflow not found' } },
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('Workflow not found');
    expect(screen.getByRole('link', { name: 'Back to workflows' })).toBeInTheDocument();
  });

  it('pencarian cepat membuka workflow lewat keyboard', async () => {
    setup('/');
    await screen.findByRole('heading', { name: 'Welcome back, Maya' });
    await userEvent.keyboard('{Control>}k{/Control}');
    await userEvent.type(await screen.findByRole('combobox', { name: /Search workflows/ }), 'contact{Enter}');
    expect(await screen.findByRole('heading', { name: sortMessages.name, level: 1 })).toBeInTheDocument();
  });
});
