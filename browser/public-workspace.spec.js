import 'dotenv/config';
import { test, expect } from 'playwright/test';
import { createServer } from 'vite';
import { createApp } from '../server/src/app.js';
import { connectDatabase, disconnectDatabase } from '../server/src/db.js';
import { Investigation } from '../server/src/models/Investigation.js';
import { initializePublicWorkspace } from '../server/src/public-workspace.js';
import { uniqueTestDatabaseUri } from '../server/test/test-database.js';

let vite, backend, base;

test.beforeAll(async () => {
  await connectDatabase(uniqueTestDatabaseUri(process.env.MONGODB_TEST_URI, 'publicbrowser'));
  await Promise.all([Investigation.init(), initializePublicWorkspace()]);
  const origins = new Set();
  backend = createApp({ publicWorkspace: true, origins, ready: async () => {} }).listen(0, '127.0.0.1');
  await new Promise((resolve) => backend.once('listening', resolve));
  vite = await createServer({ configFile: 'client/vite.config.js', root: 'client', base: '/fixrelay/', cacheDir: '../test-results/.vite-public-workspace', server: { host: '127.0.0.1', port: 0, proxy: { '/fixrelay/api': { target: 'http://127.0.0.1:' + backend.address().port, rewrite: (path) => path.slice('/fixrelay'.length) } } } });
  await vite.listen();
  base = vite.resolvedUrls.local[0];
  origins.add(new URL(base).origin);
});

test.afterAll(async () => {
  await vite?.close();
  if (backend) await new Promise((resolve) => backend.close(resolve));
  await disconnectDatabase();
});

test('subpath workspace uses one private session, persists across refresh and isolates a second visitor', async ({ page, browser, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const sessionRequests = [];
  page.on('request', (request) => { if (request.url().endsWith('/fixrelay/api/session')) sessionRequests.push(request.url()); });
  await page.goto(base + '#/workspace');
  await expect(page.getByText('No investigations yet. Create one to begin.')).toBeVisible();
  expect(sessionRequests).toHaveLength(1);
  const cookie = (await context.cookies()).find((value) => value.name === '__Host-fixrelay_session');
  expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Lax', path: '/' });
  await page.getByRole('button', { name: 'New investigation' }).click();
  await page.getByPlaceholder('Incident title').fill('Synthetic public visitor verification');
  await page.getByPlaceholder('Service').fill('checkout');
  await page.getByPlaceholder('Environment').fill('staging');
  await page.getByRole('button', { name: 'Create investigation' }).click();
  await expect(page.getByRole('heading', { name: 'Synthetic public visitor verification' })).toBeVisible();
  const detailUrl = page.url();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Synthetic public visitor verification' })).toBeVisible();
  expect(sessionRequests).toHaveLength(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const other = await browser.newContext();
  try {
    const visitor = await other.newPage();
    await visitor.goto(detailUrl);
    await expect(visitor.getByRole('alert')).toContainText('Investigation not found');
    await visitor.goto(base + '#/workspace');
    await expect(visitor.getByText('No investigations yet. Create one to begin.')).toBeVisible();
  } finally { await other.close(); }
});
