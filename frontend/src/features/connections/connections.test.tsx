import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import { discord, harbor, maya, mockApi, renderApp, sortMessages } from '@/test/utils';

function setup(route: string, extra = {}, role: 'OWNER' | 'MEMBER' = 'OWNER') {
  const fetchMock = mockApi({
    'GET /auth/me': { body: maya },
    'GET /workspaces': { body: [harbor(role)] },
    'GET /workspaces/w1/workflows': { body: [sortMessages] },
    'GET /workspaces/w1/runs': { body: { items: [], hasMore: false } },
    'GET /workspaces/w1/notifications': { body: { items: [], unread: 0 } },
    'GET /workspaces/w1/connections': { body: [discord] },
    ...extra,
  });
  renderApp(<App />, { route });
  return fetchMock;
}

describe('Koneksi', () => {
  it('menambah koneksi Discord setelah alamatnya benar', async () => {
    const bodies: unknown[] = [];
    setup('/connections', {
      'GET /workspaces/w1/connections': { body: [] },
      'POST /workspaces/w1/connections': (init: RequestInit) => {
        bodies.push(JSON.parse(String(init.body)));
        return { status: 201, body: discord };
      },
    });
    const [open] = await screen.findAllByRole('button', { name: 'New connection' });
    await userEvent.click(open);
    const dialog = within(await screen.findByRole('dialog'));
    await userEvent.click(dialog.getByText('Discord channel'));
    const url = await dialog.findByLabelText('Webhook URL');
    await userEvent.type(dialog.getByLabelText('Name'), '#support');
    expect(url).toHaveAttribute('type', 'password'); // tidak terbaca orang di sebelah
    await userEvent.type(url, 'https://evil.test/api/webhooks/1/abc');
    await userEvent.click(dialog.getByRole('button', { name: 'Save connection' }));
    expect(await dialog.findByText('Paste the full Discord webhook URL')).toBeInTheDocument();
    expect(bodies).toHaveLength(0);

    await userEvent.clear(url);
    await userEvent.type(url, 'https://discord.com/api/webhooks/123456/token-1');
    await userEvent.click(dialog.getByRole('button', { name: 'Save connection' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(bodies).toEqual([
      { type: 'DISCORD', name: '#support', webhookUrl: 'https://discord.com/api/webhooks/123456/token-1' },
    ]);
  });

  it('Telegram: chat ditemukan sendiri setelah token diisi', async () => {
    const bodies: unknown[] = [];
    const token = `123456789:${'a'.repeat(35)}`;
    setup('/connections', {
      'POST /workspaces/w1/connections/telegram-chats': { body: [{ id: '42', name: 'Maya' }] },
      'POST /workspaces/w1/connections': (init: RequestInit) => {
        bodies.push(JSON.parse(String(init.body)));
        return { status: 201, body: { ...discord, type: 'TELEGRAM' } };
      },
    });
    await userEvent.click(await screen.findByRole('button', { name: 'New connection' }));
    const dialog = within(await screen.findByRole('dialog'));
    await userEvent.type(dialog.getByLabelText('Name'), 'My phone');
    await userEvent.type(dialog.getByLabelText('Bot token'), token);
    await userEvent.click(dialog.getByRole('button', { name: 'Find my chat' }));
    await waitFor(() => expect(dialog.getByLabelText('Chat ID')).toHaveValue('42'));
    await userEvent.click(dialog.getByRole('button', { name: 'Save connection' }));
    await waitFor(() =>
      expect(bodies).toEqual([{ type: 'TELEGRAM', name: 'My phone', botToken: token, chatId: '42' }]),
    );
  });

  it('Gemini: memperingatkan soal paket gratis dan menyimpan model yang dipilih', async () => {
    const bodies: unknown[] = [];
    setup('/connections', {
      'POST /workspaces/w1/connections': (init: RequestInit) => {
        bodies.push(JSON.parse(String(init.body)));
        return { status: 201, body: { ...discord, type: 'GEMINI' } };
      },
    });
    await userEvent.click(await screen.findByRole('button', { name: 'New connection' }));
    const dialog = within(await screen.findByRole('dialog'));
    await userEvent.click(dialog.getByText('Gemini AI'));
    const key = await dialog.findByLabelText('API key', { selector: '#connection-apiKey' });
    expect(key).toHaveAttribute('type', 'password');
    expect(dialog.getByText(/Google may read the messages/)).toBeInTheDocument();
    await userEvent.type(dialog.getByLabelText('Name'), 'AI');
    await userEvent.type(key, 'a'.repeat(39));
    await userEvent.selectOptions(dialog.getByLabelText('Model'), 'gemini-3.8-flash');
    await userEvent.click(dialog.getByRole('button', { name: 'Save connection' }));
    await waitFor(() =>
      expect(bodies).toEqual([{ type: 'GEMINI', name: 'AI', apiKey: 'a'.repeat(39), model: 'gemini-3.8-flash' }]),
    );
  });

  it('Member melihat daftar tanpa tombol kelola', async () => {
    setup('/connections', {}, 'MEMBER');
    expect(await screen.findByRole('heading', { name: '#support' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New connection' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete #support' })).not.toBeInTheDocument();
  });
});

describe('Workflow yang berjalan sendiri', () => {
  const active = { ...sortMessages, status: 'ACTIVE', publishedRevision: 3 };

  it('menampilkan alamat webhook, dan jeda langsung mengubah keadaannya', async () => {
    setup('/workflows/wf1', {
      'GET /workspaces/w1/workflows/wf1': { body: active },
      'POST /workspaces/w1/workflows/wf1/pause': { body: { ...active, status: 'PAUSED' } },
    });
    expect(await screen.findByRole('heading', { name: 'Listening for data' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Publish/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Address and example' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText('Webhook address')).toHaveValue('http://localhost:3000/api/hooks/wf1/token');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Done' }));

    await userEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(await screen.findByRole('button', { name: 'Resume' })).toBeInTheDocument();
  });

  it('draf yang berbeda dari versi terbit ditandai dan bisa diterbitkan', async () => {
    setup('/workflows/wf1', { 'GET /workspaces/w1/workflows/wf1': { body: { ...active, publishedRevision: 2 } } });
    expect(await screen.findByText('Unpublished changes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publish changes' })).toBeInTheDocument();
  });

  it('yang bukan pengelola tidak melihat alamat maupun tombol terbit', async () => {
    setup('/workflows/wf1', {
      'GET /workspaces/w1/workflows/wf1': { body: { ...sortMessages, canManage: false, webhookPath: null } },
    });
    expect(await screen.findByRole('heading', { name: 'Not running on its own yet' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Address and example' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument();
  });
});
