import { test, expect } from 'playwright/test';
import { createServer } from 'vite';

let vite, base;
test.beforeAll(async () => {
  process.env.VITE_PUBLIC_DEMO = '1';
  vite = await createServer({ configFile: 'client/vite.config.js', root: 'client', cacheDir: '../test-results/.vite-public', server: { host: '127.0.0.1', port: 0, proxy: {} } });
  await vite.listen();
  base = vite.resolvedUrls.local[0];
});
test.afterAll(async () => { await vite?.close(); delete process.env.VITE_PUBLIC_DEMO; });

test('public workspace explores source-derived cases without an API', async ({ page }) => {
  const requests = [];
  page.on('request', (request) => { if (request.url().includes('/api/')) requests.push(request.url()); });
  await page.goto(base);
  await page.getByRole('link', { name: 'Explore demo workspace' }).first().click();
  await expect(page.getByRole('heading', { name: 'Explore an investigation' })).toBeVisible();
  await expect(page.getByText('Browser demo · synthetic data')).toBeVisible();
  await expect(page.getByText('Workspace API unavailable')).toHaveCount(0);
  await page.getByRole('button', { name: 'Search error rate' }).click();
  await expect(page.getByRole('heading', { name: 'Search error rate' })).toBeVisible();
  await expect(page.locator('.public-tab .entry')).toHaveCount(3);
  await page.getByRole('tab', { name: 'Diagnosis' }).click();
  await expect(page.getByRole('heading', { name: 'Competing causes' })).toBeVisible();
  await page.getByRole('button', { name: 'Add independent trace · T1' }).click();
  await expect(page.getByRole('button', { name: 'Remove independent trace' })).toBeVisible();
  await page.getByRole('tab', { name: 'Evidence' }).click();
  await expect(page.locator('.public-tab .entry')).toHaveCount(5);
  await page.getByRole('tab', { name: 'Recovery' }).click();
  await expect(page.getByRole('heading', { name: 'Recovery check' })).toBeVisible();
  await page.getByRole('tab', { name: 'Replay' }).click();
  await page.getByRole('button', { name: /Next/ }).click();
  await expect(page.getByText('Step 2 of 6')).toBeVisible();
  expect(requests).toEqual([]);
});
