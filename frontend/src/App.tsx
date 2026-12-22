import { t, useLang } from '@/lib/i18n';
import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { GuestOnly, RequireAuth, RequireWorkspace } from '@/components/auth/route-guards';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * Setiap halaman dimuat terpisah (code splitting dengan React.lazy), jadi pengguna hanya
 * mengunduh kode halaman yang dibuka. Ini juga menghilangkan peringatan bundle > 500 kB.
 */
const page = <T, K extends keyof T>(load: () => Promise<T>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] as React.ComponentType })));

// Layout aplikasi (sidebar dan pencarian) juga dimuat terpisah: tidak dibutuhkan di halaman login.
const AppLayout = page(() => import('@/components/layout/app-layout'), 'AppLayout');
const LoginPage = page(() => import('@/features/auth/login-page'), 'LoginPage');
const RegisterPage = page(() => import('@/features/auth/register-page'), 'RegisterPage');
const JoinPage = page(() => import('@/features/invites/join-page'), 'JoinPage');
const CreateWorkspacePage = page(() => import('@/features/onboarding/create-workspace-page'), 'CreateWorkspacePage');
const DashboardPage = page(() => import('@/features/dashboard/dashboard-page'), 'DashboardPage');
const WorkflowsPage = page(() => import('@/features/workflows/workflows-page'), 'WorkflowsPage');
const WorkflowDetailPage = page(() => import('@/features/workflows/workflow-detail-page'), 'WorkflowDetailPage');
const BuilderPage = page(() => import('@/features/builder/builder-page'), 'BuilderPage');
const RunsPage = page(() => import('@/features/runs/runs-page'), 'RunsPage');
const RunDetailPage = page(() => import('@/features/runs/run-detail-page'), 'RunDetailPage');
const TemplatesPage = page(() => import('@/features/templates/templates-page'), 'TemplatesPage');
const ConnectionsPage = page(() => import('@/features/connections/connections-page'), 'ConnectionsPage');
const TeamPage = page(() => import('@/features/team/team-page'), 'TeamPage');
const SettingsPage = page(() => import('@/features/settings/settings-page'), 'SettingsPage');

function PageFallback() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label={t('Loading page')}>
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-4 w-80" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Skeleton className="h-40 rounded-2xl" />
        <Skeleton className="h-40 rounded-2xl" />
        <Skeleton className="h-40 rounded-2xl" />
      </div>
    </div>
  );
}

const withSuspense = (el: React.ReactNode) => <Suspense fallback={<PageFallback />}>{el}</Suspense>;

/**
 * Routing:
 * - /login, /register  : hanya untuk tamu
 * - /join/:token       : terbuka; meminta login jika belum
 * - /onboarding        : wajib login
 * - halaman aplikasi   : wajib login dan punya workspace aktif
 */
export default function App() {
  useLang(); // ganti bahasa → semua halaman dirender ulang
  return (
    <Routes>
      <Route element={<GuestOnly />}>
        <Route path="login" element={withSuspense(<LoginPage />)} />
        <Route path="register" element={withSuspense(<RegisterPage />)} />
      </Route>
      <Route path="join/:token" element={withSuspense(<JoinPage />)} />

      <Route element={<RequireAuth />}>
        <Route path="onboarding" element={withSuspense(<CreateWorkspacePage />)} />
        <Route element={<RequireWorkspace />}>
          <Route element={withSuspense(<AppLayout />)}>
            <Route index element={withSuspense(<DashboardPage />)} />
            <Route path="workflows" element={withSuspense(<WorkflowsPage />)} />
            <Route path="workflows/:workflowId" element={withSuspense(<WorkflowDetailPage />)} />
            <Route path="workflows/:workflowId/builder" element={withSuspense(<BuilderPage />)} />
            <Route path="runs" element={withSuspense(<RunsPage />)} />
            <Route path="runs/:runId" element={withSuspense(<RunDetailPage />)} />
            <Route path="templates" element={withSuspense(<TemplatesPage />)} />
            <Route path="connections" element={withSuspense(<ConnectionsPage />)} />
            <Route path="team" element={withSuspense(<TeamPage />)} />
            <Route path="settings" element={withSuspense(<SettingsPage />)} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
