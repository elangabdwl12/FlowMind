import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type Page } from '@playwright/test';
import { loginViaUi, queryOne } from './helpers.js';

test.use({ viewport: { width: 1440, height: 900 } });

/** Aplikasi tiruan yang menerima kiriman langkah HTTP. */
let app: Server;
let orders: string;
const received: { url?: string; body: string }[] = [];
test.beforeAll(async () => {
  app = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk: Buffer) => (body += chunk.toString()));
    req.on('end', () => {
      received.push({ url: req.url, body });
      res.writeHead(req.url === '/broken' ? 404 : 201).end();
    });
  });
  await new Promise<void>((done) => app.listen(0, done));
  orders = `http://localhost:${(app.address() as AddressInfo).port}`;
});
test.afterAll(() => app.close());

const settings = (page: Page) => page.getByRole('complementary', { name: 'Details' });

async function createWorkflow(page: Page, name: string, trigger: string) {
  await page.getByRole('link', { name: 'Workflows', exact: true }).click();
  await page.getByRole('button', { name: 'New workflow' }).first().click();
  await page.getByRole('dialog').getByLabel('Name').fill(name);
  await page.getByRole('dialog').getByRole('button', { name: 'Create draft' }).click();
  await page.locator('.react-flow__node', { hasText: 'Manual start' }).click();
  await settings(page).getByLabel('Starts with').selectOption(trigger);
}

test('formulir dari luar memulai versi terbit, bukan draf yang sedang diedit', async ({ page, request }) => {
  await loginViaUi(page, 'raka@harbor.test');
  await createWorkflow(page, `Orders ${Date.now()}`, 'Webhook');
  await settings(page).getByLabel('Extra fields you will send').fill('city');
  const palette = page.getByRole('region', { name: 'Add a step' });
  await palette.getByRole('button', { name: 'In-app notification' }).click();
  await palette.getByRole('button', { name: 'HTTP request' }).click();
  await settings(page).getByLabel('Method').selectOption('POST');

  // Tanpa alamat belum boleh terbit.
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Choose a connection or address for every action before publishing')).toBeVisible();
  await settings(page).getByLabel('Address', { exact: true }).fill(`${orders}/new?city=`);
  await settings(page).getByRole('button', { name: '+ city' }).click();
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Publish/ })).toHaveCount(0);

  // Ubah draf setelah terbit: kiriman berikutnya tetap memakai versi terbit.
  await settings(page).getByLabel('Address', { exact: true }).fill(`${orders}/draft`);
  await expect(page.getByRole('button', { name: 'Publish changes' })).toBeVisible();
  await page.getByRole('link', { name: /^Back to Orders/ }).click();
  await expect(page.getByText('Unpublished changes')).toBeVisible();

  await page.getByRole('button', { name: 'Address and example' }).click();
  const address = await page.getByLabel('Webhook address').inputValue();
  await page.getByRole('button', { name: 'Done' }).click();
  const answer = await request.post(address, { form: { message: 'Two mugs please', city: 'Solo & Yogya' } });
  expect(answer.status()).toBe(202);

  await expect.poll(() => received.map((r) => r.url)).toEqual(['/new?city=Solo%20%26%20Yogya']);
  expect(JSON.parse(received[0].body)).toMatchObject({ message: 'Two mugs please', city: 'Solo & Yogya' });
  await page.reload();
  await page.getByRole('button', { name: /Notifications, \d+ unread/ }).click();
  await expect(page.getByRole('menuitem', { name: /Two mugs please/ })).toBeVisible();
  await page.keyboard.press('Escape');

  // Dijeda: kiriman ditolak. Alamat diganti: yang lama tidak dikenal.
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
  expect((await request.post(address, { data: { message: 'x' } })).status()).toBe(409);
  await page.getByRole('button', { name: 'Address and example' }).click();
  await page.getByRole('button', { name: 'Replace the address' }).click();
  await page.getByRole('button', { name: 'Yes, replace it' }).click();
  await expect(page.getByLabel('Webhook address')).not.toHaveValue(address);
  expect((await request.post(address, { data: { message: 'x' } })).status()).toBe(404);
});

test('jadwal berjalan sendiri, dan kegagalannya masuk notifikasi', async ({ page }) => {
  await loginViaUi(page, 'noah@harbor.test');
  const name = `Nightly ${Date.now()}`;
  await createWorkflow(page, name, 'Schedule');
  await settings(page).getByLabel('Run at').fill('23:45');
  await page.getByRole('region', { name: 'Add a step' }).getByRole('button', { name: 'HTTP request' }).click();
  await settings(page).getByLabel('Address', { exact: true }).fill(`${orders}/broken`);
  await page.getByRole('button', { name: 'Publish' }).click();
  await page.getByRole('link', { name: `Back to ${name}` }).click();
  await expect(page.getByRole('heading', { name: /Next run: .*11:45/ })).toBeVisible();

  // Majukan gilirannya ke sekarang, daripada menunggu malam.
  await queryOne(`UPDATE "Workflow" SET "nextRunAt" = now() AT TIME ZONE 'UTC' WHERE name = $1 RETURNING id`, [name]);
  await expect(page.getByRole('region', { name: 'Recent runs' }).getByText('Failed')).toBeVisible({ timeout: 25_000 });
  await page.reload();
  await expect(page.getByRole('heading', { name: /Next run: .*11:45/ })).toBeVisible();
  await page.getByRole('button', { name: /Notifications, \d+ unread/ }).click();
  await expect(page.getByRole('menuitem', { name: /Run failed: The server answered 404/ })).toBeVisible();
});

test('Admin menyimpan koneksi, rahasianya tidak pernah tampil lagi', async ({ page }) => {
  await loginViaUi(page, 'dewi@harbor.test');
  await page.getByRole('link', { name: 'Connections', exact: true }).click();
  await page.getByRole('button', { name: 'New connection' }).first().click();
  const dialog = page.getByRole('dialog');
  const name = `Orders API ${Date.now()}`;
  await dialog.getByText('API key', { exact: true }).click();
  await dialog.getByLabel('Name', { exact: true }).fill(name);
  await dialog.getByLabel('Address').fill('https://api.example.com/v1');
  await dialog.getByLabel('Key or token').fill('rahasia-sekali-42');
  const [reply] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/connections') && r.request().method() === 'POST'),
    dialog.getByRole('button', { name: 'Save connection' }).click(),
  ]);
  expect(await reply.text()).not.toContain('rahasia-sekali');
  await expect(page.getByRole('heading', { name })).toBeVisible();
  const { secret } = await queryOne<{ secret: string }>('SELECT secret FROM "Connection" WHERE name = $1', [name]);
  expect(secret).toMatch(/^v1\./);
  expect(secret).not.toContain('rahasia');

  await page.getByRole('button', { name: `Delete ${name}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('heading', { name })).toHaveCount(0);
});
