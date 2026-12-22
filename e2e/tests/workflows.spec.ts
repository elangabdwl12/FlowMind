import { expect, test } from '@playwright/test';
import { expectOnDashboard, loginViaUi, queryOne } from './helpers.js';

test('buat dari template, lihat jalurnya, ubah, duplikat, lalu hapus', async ({ page }) => {
  await loginViaUi(page, 'maya@harbor.test');
  await expectOnDashboard(page, 'Maya', 'Harbor Studio');

  // Buat dari template.
  await page.getByRole('link', { name: 'Templates' }).click();
  await page.getByRole('button', { name: 'Use template Sort contact form messages' }).click();
  await page.getByLabel('Name').fill('Support inbox');
  await page.getByRole('button', { name: 'Create draft' }).click();
  await expect(page.getByRole('heading', { name: 'Support inbox', level: 1 })).toBeVisible();

  // Pratinjau cabang "No": Add to inbox ikut dilalui, Alert the team tidak.
  await page.getByLabel('Branch to preview').selectOption('no');
  await page.getByRole('button', { name: 'Preview path' }).click();
  const node = (name: string) => page.locator('.react-flow__node').filter({ hasText: name });
  await expect(node('Add to inbox').locator('[data-state=done]')).toBeVisible();
  await expect(node('Alert the team').locator('[data-state=skipped]')).toBeVisible();

  // Detail langkah.
  await node('Alert the team').click();
  await expect(page.getByRole('complementary', { name: 'Details' })).toContainText('Urgent: {{summary}}');

  // Ubah nama, tetap tersimpan setelah halaman dimuat ulang.
  await page.getByRole('button', { name: 'Actions for Support inbox' }).click();
  await page.getByRole('menuitem', { name: 'Edit details' }).click();
  await page.getByLabel('Name').fill('Support triage');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Support triage', level: 1 })).toBeVisible();

  // Duplikat, lalu hapus salinannya.
  await page.getByRole('button', { name: 'Actions for Support triage' }).click();
  await page.getByRole('menuitem', { name: 'Duplicate' }).click();
  await page.getByRole('link', { name: 'Workflows' }).first().click();
  const list = page.getByRole('list', { name: 'Workflows' });
  await expect(list.getByRole('link', { name: 'Support triage (copy)' })).toBeVisible();
  await page.getByRole('button', { name: 'Actions for Support triage (copy)' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete workflow' }).click();
  // Tunggu yang asli terlihat dulu: selama dialog terbuka, daftar tersembunyi dari pencarian role.
  await expect(list.getByRole('link', { name: 'Support triage', exact: true })).toBeVisible();
  await expect(list.getByRole('link', { name: 'Support triage (copy)' })).toHaveCount(0);
});

test('Member hanya bisa mengubah workflow buatannya', async ({ page }) => {
  await loginViaUi(page, 'raka@harbor.test');
  await expectOnDashboard(page, 'Raka', 'Harbor Studio');
  await page.getByRole('link', { name: 'Workflows', exact: true }).click();

  await page.getByRole('button', { name: 'Actions for Daily sales digest' }).click();
  await expect(page.getByRole('menuitem', { name: 'Duplicate' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Delete' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Actions for Orders from email' }).click();
  await expect(page.getByRole('menuitem', { name: 'Delete' })).toBeVisible();

  // Permintaan langsung ke API (melewati UI) tetap ditolak.
  const { id, workspaceId } = await queryOne<{ id: string; workspaceId: string }>(
    `SELECT id, "workspaceId" FROM "Workflow" WHERE name = 'Daily sales digest'`,
  );
  const url = `/api/workspaces/${workspaceId}/workflows/${id}`;
  expect((await page.request.delete(url)).status()).toBe(403);
  expect((await page.request.patch(url, { data: { name: 'Mine now' } })).status()).toBe(403);
});

test('pencarian cepat membuka workflow', async ({ page }) => {
  await loginViaUi(page, 'maya@harbor.test');
  await expectOnDashboard(page, 'Maya', 'Harbor Studio');
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Search workflows and pages' }).fill('meeting');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Summarize meeting notes', level: 1 })).toBeVisible();
});

test('pilihan bahasa tetap tersimpan setelah halaman dimuat ulang', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Language: EN' }).click();
  await page.getByRole('menuitem', { name: 'Bahasa Indonesia' }).click();
  await expect(page.getByRole('heading', { name: 'Masuk', level: 1 })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Masuk', level: 1 })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
});
