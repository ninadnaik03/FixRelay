import 'dotenv/config';
import { test, expect } from 'playwright/test';
import { createServer } from 'vite';
import { app } from '../server/src/app.js';
import { connectDatabase, disconnectDatabase } from '../server/src/db.js';
import { Investigation } from '../server/src/models/Investigation.js';
import { seedScenarios, scenarios } from '../server/src/seed/scenarios.js';

let apiServer;
let vite;
let base;
const title = `Browser regression ${Date.now()}`;

test.beforeAll(async () => {
  await connectDatabase(process.env.MONGODB_TEST_URI);
  await seedScenarios();
  apiServer = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => apiServer.once('listening', resolve));
  const port = apiServer.address().port;
  vite = await createServer({ configFile: 'client/vite.config.js', root: 'client', server: { host: '127.0.0.1', port: 0, proxy: { '/api': `http://127.0.0.1:${port}` } } });
  await vite.listen();
  base = vite.resolvedUrls.local[0];
});

test.afterAll(async () => {
  await Investigation.deleteMany({ title });
  await Investigation.deleteMany({ title: { $in: scenarios.map((entry) => entry.title) } });
  if (vite) await vite.close();
  if (apiServer) await new Promise((resolve) => apiServer.close(resolve));
  await disconnectDatabase();
});

test('create, refresh, evidence conflict, prompt and recovery', async ({ page, context }) => {
  const browserErrors = [];
  page.on('pageerror', (error) => browserErrors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') browserErrors.push(message.text()); });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(base);
  await expect(page.getByText('SYNTHETIC · Checkout latency recovered after rollback')).toBeVisible();
  await page.getByPlaceholder('Incident title').fill(title);
  await page.getByPlaceholder('Service', { exact: true }).fill('checkout');
  await page.getByPlaceholder('Environment', { exact: true }).fill('staging');
  await page.getByRole('button', { name: 'Create investigation' }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  for (const [index, value] of [5, 8].entries()) {
    await page.getByPlaceholder('Source').fill('synthetic browser check');
    await page.locator('input[name="observedAt"]').fill('2026-12-18T10:00');
    await page.getByPlaceholder('Provenance URL or note').fill('browser regression');
    await page.locator('textarea[name="payload"]').fill(JSON.stringify({ name: 'errors', value, unit: '%', window: '10m' }));
    await page.getByRole('button', { name: 'Add evidence' }).click();
    await expect(page.locator('#evidence article.entry')).toHaveCount(index + 1);
  }
  await expect(page.locator('.conflict')).toContainText('Conflicting values for errors');
  await page.getByRole('button', { name: 'Copy prompt' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Observed facts');
  await page.locator('input[name="metric"]').fill('errors');
  await page.locator('input[name="unit"]').fill('%');
  await page.locator('input[name="before"]').fill('8');
  await page.locator('input[name="after"]').fill('1');
  await page.locator('input[name="threshold"]').fill('2');
  await page.locator('input[name="beforeWindow"]').fill('before');
  await page.locator('input[name="afterWindow"]').fill('after');
  await page.getByRole('button', { name: 'Classify recovery' }).click();
  await expect(page.locator('.pass')).toBeVisible();
  await page.locator('input[name="metric"]').fill('errors');
  await page.locator('input[name="unit"]').fill('%');
  await page.locator('input[name="before"]').fill('8');
  await page.locator('input[name="after"]').fill('4');
  await page.locator('input[name="threshold"]').fill('2');
  await page.locator('input[name="beforeWindow"]').fill('before');
  await page.locator('input[name="afterWindow"]').fill('after');
  await page.getByRole('button', { name: 'Classify recovery' }).click();
  await expect(page.locator('.fail')).toBeVisible();
  await page.locator('input[name="metric"]').fill('errors');
  await page.locator('input[name="unit"]').fill('%');
  await page.locator('input[name="before"]').fill('8');
  await page.locator('input[name="threshold"]').fill('2');
  await page.locator('input[name="beforeWindow"]').fill('before');
  await page.getByRole('button', { name: 'Classify recovery' }).click();
  await expect(page.locator('.inconclusive')).toBeVisible();
  expect(browserErrors.filter((message) => /moduleType|vite-react-refresh-wrapper|transform|rolldown/i.test(message))).toEqual([]);
});
