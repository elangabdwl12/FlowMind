import { screen } from '@testing-library/react';
import App from './App';
import { harbor, mockApi, renderApp, maya } from './test/utils';

describe('App routing', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('mengarahkan tamu ke halaman login', async () => {
    mockApi({ 'GET /auth/me': { status: 401, body: { message: 'Please sign in first' } } });
    renderApp(<App />, { route: '/team' });
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('user tanpa workspace diarahkan ke onboarding', async () => {
    mockApi({ 'GET /auth/me': { body: maya }, 'GET /workspaces': { body: [] } });
    renderApp(<App />);
    expect(await screen.findByRole('heading', { name: /Create your first workspace/ })).toBeInTheDocument();
  });

  it('user dengan workspace melihat layout lengkap dengan nama asli', async () => {
    mockApi({
      'GET /auth/me': { body: maya },
      'GET /workspaces': { body: [harbor('OWNER')] },
      'GET /workspaces/w1/workflows': { body: [] },
    });
    renderApp(<App />);
    expect(await screen.findByRole('heading', { name: 'Welcome back, Maya', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Search workflows/ })).toBeInTheDocument();
    expect(screen.getAllByText('Maya Hartono').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Active workspace: Harbor Studio/ })).toBeInTheDocument();
  });
});
