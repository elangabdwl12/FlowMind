import { expect, test, type Page } from '@playwright/test';
import { expectOnDashboard, loginViaUi, queryOne } from './helpers.js';

const banner = (page: Page) => page.locator('[data-run-status]');
const node = (page: Page, name: string) => page.locator('.react-flow__node').filter({ hasText: name });

async function openRunDialog(page: Page, workflow: string) {
  await page.getByRole('link', { name: 'Workflows', exact: true }).click();
  await page.getByRole('link', { name: workflow, exact: true }).click();
  await page.getByRole('button', { name: 'Run', exact: true }).click();
}

test('jalankan workflow, ikuti cabangnya, lalu terima notifikasi', async ({ page }) => {
  await loginViaUi(page, 'maya@harbor.test');
  await expectOnDashboard(page, 'Maya', 'Harbor Studio');

  // Pesan mendesak melewati cabang Yes.
  await openRunDialog(page, 'Sort contact form messages');
  await page.getByRole('button', { name: 'Start run' }).click();
  await expect(banner(page)).toHaveAttribute('data-run-status', 'SUCCEEDED');
  await expect(node(page, 'Alert the team').locator('[data-state=done]')).toBeVisible();
  await expect(node(page, 'Add to inbox').locator('[data-state=skipped]')).toBeVisible();

  // Mode gelap juga berlaku di dalam kanvas.
  await page.getByRole('button', { name: 'Dark mode' }).click();
  await expect(node(page, 'Alert the team').locator('[data-state]')).toHaveCSS('background-color', 'rgb(23, 26, 34)');

  // Pesan biasa melewati cabang No dan masuk ke notifikasi.
  await openRunDialog(page, 'Sort contact form messages');
  await page.getByLabel('Test message').fill('What are your opening hours?');
  await page.getByRole('button', { name: 'Start run' }).click();
  await expect(banner(page)).toHaveAttribute('data-run-status', 'SUCCEEDED');
  await page.getByRole('button', { name: /Notifications, \d+ unread/ }).click();
  await expect(page.getByRole('menuitem', { name: /What are your opening hours/ })).toBeVisible();
});

test('kegagalan sementara dicoba ulang; kegagalan tetap bisa dijalankan lagi', async ({ page }) => {
  await loginViaUi(page, 'maya@harbor.test');
  await expectOnDashboard(page, 'Maya', 'Harbor Studio');

  await openRunDialog(page, 'Summarize meeting notes');
  await page.getByLabel('Test a failure').selectOption('ONCE');
  await page.getByRole('button', { name: 'Start run' }).click();
  await expect(banner(page)).toHaveAttribute('data-run-status', 'WAITING');
  await expect(banner(page)).toHaveAttribute('data-run-status', 'SUCCEEDED');
  await expect(page.getByText(/2 attempts/).first()).toBeVisible();

  await openRunDialog(page, 'Summarize meeting notes');
  await page.getByLabel('Test a failure').selectOption('ALWAYS');
  await page.getByRole('button', { name: 'Start run' }).click();
  await expect(banner(page)).toHaveAttribute('data-run-status', 'FAILED', { timeout: 25_000 });
  await expect(page.getByText(/3 attempts/)).toBeVisible();

  await page.getByRole('button', { name: 'Run again' }).click();
  await expect(banner(page)).toHaveAttribute('data-run-status', 'SUCCEEDED');

  await page.getByRole('link', { name: 'Runs', exact: true }).first().click();
  await page.getByRole('button', { name: 'Failed' }).click();
  const latest = page.getByRole('list', { name: 'Runs' }).getByRole('listitem').first();
  await expect(latest).toContainText('Summarize meeting notes');
  await expect(latest).toContainText(/just now|1 minute ago/);
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await page.getByRole('button', { name: 'Load more' }).click(); // riwayat contoh lebih dari satu halaman
  await expect(page.getByRole('list', { name: 'Runs' }).getByRole('listitem')).toHaveCount(40);
});

test('grafik dashboard membaca riwayat eksekusi', async ({ page }) => {
  await loginViaUi(page, 'dewi@harbor.test');
  await expectOnDashboard(page, 'Dewi', 'Harbor Studio');
  const chart = page.getByRole('region', { name: 'Runs per day' });
  await expect(chart.locator('.recharts-bar-rectangle').first()).toBeVisible();
  await chart.locator('.recharts-surface').first().hover();
  await expect(chart.locator('.recharts-tooltip-wrapper')).toContainText('Succeeded');
  await page.getByRole('region', { name: 'Busiest workflows' }).getByRole('link').first().click();
  await expect(page).toHaveURL(/\/workflows\/.+/);
});

test('hak akses eksekusi: Member dan orang luar', async ({ page }) => {
  await loginViaUi(page, 'raka@harbor.test');
  await expectOnDashboard(page, 'Raka', 'Harbor Studio');
  await page.getByRole('link', { name: 'Workflows', exact: true }).click();
  await page.getByRole('link', { name: 'Daily sales digest', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Preview path' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Run', exact: true })).toHaveCount(0);

  const { id, workspaceId } = await queryOne<{ id: string; workspaceId: string }>(
    `SELECT id, "workspaceId" FROM "Workflow" WHERE name = 'Daily sales digest'`,
  );
  const url = `/api/workspaces/${workspaceId}/workflows/${id}/runs`;
  expect((await page.request.post(url, { data: {} })).status()).toBe(403);
  expect((await page.request.get(`/api/workspaces/${workspaceId}/runs/stats?timeZone=X`)).status()).toBe(400);
  expect((await page.request.get(`/api/workspaces/${workspaceId}/runs?status=X`)).status()).toBe(400);
});

test('riwayat disaring menurut waktu dan cara mulai; dashboard menghitung AI sungguhan', async ({ page }) => {
  // Data contoh memakai AI simulasi, jadi token diisi langsung seolah-olah satu langkah memakai AI sungguhan.
  await queryOne(
    `UPDATE "RunStep" SET "aiTokens" = 1234, "startedAt" = now() WHERE id =
      (SELECT s.id FROM "RunStep" s JOIN "Run" r ON r.id = s."runId" JOIN "Workspace" w ON w.id = r."workspaceId"
       WHERE w.name = 'Harbor Studio' AND s."aiTokens" IS NULL ORDER BY r."createdAt" LIMIT 1)`,
  );
  await loginViaUi(page, 'noah@harbor.test');
  await expectOnDashboard(page, 'Noah', 'Harbor Studio');
  await expect(page.getByRole('region', { name: 'AI usage' })).toContainText('1,234 tokens');

  await page.getByRole('link', { name: 'Runs', exact: true }).first().click();
  const items = page.getByRole('list', { name: 'Runs' }).getByRole('listitem');
  await page.getByLabel('Filter by how it started').selectOption('SCHEDULE');
  await expect(page).toHaveURL(/source=SCHEDULE/);
  await page.getByLabel('Filter by time').selectOption('7');
  await expect(items.first()).toBeVisible();
  await items.first().getByRole('link').click();
  await page.getByRole('main').getByRole('link', { name: 'Runs', exact: true }).click();
  await expect(page).toHaveURL(/source=SCHEDULE&days=7/);
  await expect(page.getByLabel('Filter by time')).toHaveValue('7');
});
