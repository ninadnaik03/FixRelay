import { test, expect } from 'playwright/test';
import { createServer } from 'vite';
import { access, mkdir } from 'node:fs/promises';

let vite, base;
const screenshots = process.env.FIXRELAY_SCREENSHOTS || 'test-results/screenshots';
const widths = [320, 390, 768, 1024, 1440, 1920];

test.beforeAll(async () => {
  vite = await createServer({ configFile: 'client/vite.config.js', root: 'client', cacheDir: '../test-results/.vite-documentation', server: { host: '127.0.0.1', port: 0, proxy: {} } });
  await vite.listen();
  base = vite.resolvedUrls.local[0];
  await mkdir(screenshots, { recursive: true });
});

test.afterAll(async () => { await vite?.close(); });

test('failed documentation import shows a retry and recovers on reload', async ({ page }) => {
  await page.route('**/src/Documentation.jsx*', (route) => route.abort());
  await page.goto(base + '#/docs/introduction');
  await expect(page.getByRole('alert')).toContainText('could not be loaded');
  await page.unroute('**/src/Documentation.jsx*');
  await page.getByRole('button', { name: 'Retry page' }).click();
  await expect(page.getByRole('heading', { name: 'From incident to resolution.' })).toBeVisible();
});

async function openChapter(page, slug, anchor) {
  await page.goto(base + '#/docs/' + slug + (anchor ? '/' + anchor : ''));
  await expect(page.locator('.docs-article h1')).toBeVisible();
}

test('every documentation chapter renders offline across the supported widths', async ({ page }) => {
  test.setTimeout(150000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openChapter(page, 'introduction');
  const errors = [];
  const backendRequests = [];
  const sources = new Set();
  const destinations = new Map();
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => { if (new URL(request.url()).pathname.startsWith('/api/')) backendRequests.push(request.url()); });
  const topics = await page.getByLabel('Documentation topics').locator('option').evaluateAll((items) => items.map((item) => item.value));
  expect(topics).toHaveLength(20);
  for (const slug of topics) {
    await openChapter(page, slug);
    await expect(page.getByLabel('Documentation topics')).toHaveValue(slug);
    const sections = await page.locator('.doc-section').evaluateAll((items) => items.map((item) => item.id));
    expect(sections.length).toBeGreaterThanOrEqual(2);
    destinations.set(slug, sections);
    const hrefs = await page.locator('.docs-article a').evaluateAll((items) => items.map((a) => a.getAttribute('href')));
    for (const href of hrefs) if (href?.includes('/FixRelay/blob/main/')) sources.add(href.split('/blob/main/')[1]);
    for (const width of widths) {
      await page.setViewportSize({ width, height: 950 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth), slug + ' at ' + width).toBeLessThanOrEqual(width);
      if ([390, 768, 1440, 1920].includes(width)) await page.screenshot({ path: screenshots + '/docs-' + slug + '-' + width + '.png' });
    }
  }
  for (const path of sources) await access(path);

  for (const slug of topics) {
    await openChapter(page, slug);
    const hrefs = await page.locator('.docs-article a[href^="#/docs/"]').evaluateAll((items) => items.map((a) => a.getAttribute('href')));
    for (const href of hrefs) {
      const [, , target, section] = href.split('/');
      expect(destinations.has(target), href).toBe(true);
      if (section) expect(destinations.get(target), href).toContain(section);
    }
  }
  expect(errors).toEqual([]);
  expect(backendRequests).toEqual([]);
});

test('Code0 Usage is beside Home, directly addressable, and has four sourced activities', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto(base);
  const links = page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link');
  await expect(links.nth(1)).toHaveText('Code0 Usage');
  await links.nth(1).click();
  await expect(page.getByRole('heading', { name: 'How I built FixRelay with Code0.' })).toBeVisible();
  await expect(page.getByText('Ninad Nagaraj Naik', { exact: true })).toBeVisible();
  await expect(page.getByText('What I independently verified', { exact: true })).toHaveCount(4);
  await page.getByRole('navigation', { name: 'Journal contents' }).getByRole('link', { name: 'Persist investigations in MongoDB' }).click();
  await expect(page.locator('#persistence')).toBeFocused();
  await page.reload();
  await expect(page.locator('#persistence')).toBeFocused();
  await page.goto(base + 'code0-usage');
  await expect(page.getByRole('heading', { name: 'How I built FixRelay with Code0.' })).toBeVisible();
  for (const width of widths) {
    await page.setViewportSize({ width, height: 950 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if ([390, 768, 1440, 1920].includes(width)) await page.screenshot({ path: screenshots + '/code0-usage-' + width + '.png' });
  }
  await page.locator('#persistence').screenshot({ path: screenshots + '/code0-activity.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  const menu = page.getByRole('navigation', { name: 'Mobile navigation' });
  await expect(menu.getByRole('link').nth(1)).toHaveText('Code0 Usage');
  await page.screenshot({ path: screenshots + '/docs-mobile-navigation.png' });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Open navigation' })).toBeFocused();
});

test('documentation diagrams, scoring, recovery, replay, and API examples are interactive', async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 950 });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openChapter(page, 'architecture', 'request-lifecycle');
  await expect(page.locator('#request-lifecycle')).toBeFocused();
  const locate = page.getByRole('button', { name: '3 Receive and locate' });
  await locate.focus();
  await page.keyboard.press('Enter');
  await expect(locate).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#request-lifecycle .doc-flow-detail')).toContainText('A missing or malformed ID returns 404');
  await page.locator('#request-lifecycle').screenshot({ path: screenshots + '/docs-request-lifecycle.png' });
  await page.getByRole('button', { name: 'Synthetic demo', exact: true }).click();
  await expect(page.locator('#system-map .doc-flow-detail')).toContainText('The player makes no operational API requests.');
  await expect(page.getByRole('list', { name: 'Selected connections' })).toContainText('Homepage');
  await page.getByRole('navigation', { name: 'On this page' }).getByRole('link', { name: 'One investigation document' }).click();
  await expect(page.locator('#persistence')).toBeFocused();
  await page.goBack();
  await expect(page.locator('#request-lifecycle')).toBeFocused();

  await openChapter(page, 'reasoning-methodology');
  await expect(page.getByRole('table', { name: 'Ordered candidates' })).toContainText('2.56');
  await page.getByRole('radio', { name: 'Exclude trace T1' }).check();
  await expect(page.getByText('Recommendation withheld', { exact: true })).toBeVisible();
  await page.getByRole('radio', { name: 'Remove the deployment candidate' }).check();
  await expect(page.locator('.doc-outcome')).toContainText('Local diagnostic evidence is stronger outside the candidate set');

  await openChapter(page, 'open-set-diagnosis');
  await page.getByRole('button', { name: 'Are the candidates too close?' }).click();
  await expect(page.locator('#decision-tree .doc-flow-detail')).toContainText('lead over the next candidate');

  await openChapter(page, 'evidence-recommendations');
  await expect(page.getByRole('table', { name: 'Manual recommendations from the production policy' })).toContainText('Retrieve caller and dependency traces');
  await page.getByRole('radio', { name: 'After adding trace T1' }).check();
  await expect(page.locator('.doc-outcome')).toContainText('Leading hypothesis: Deployment regression');

  await openChapter(page, 'quick-start');
  await page.getByRole('radio', { name: 'Windows CMD' }).check();
  await expect(page.locator('#prerequisites pre').first()).toContainText('copy .env.example .env');
  await page.getByRole('radio', { name: 'macOS / Linux' }).check();
  await expect(page.locator('#prerequisites pre').first()).toContainText('cp .env.example .env');

  await openChapter(page, 'evidence-validation');
  await page.getByRole('radio', { name: 'Missing timestamp' }).check();
  await expect(page.getByText('Rejected by schema.', { exact: true })).toBeVisible();
  await page.getByRole('radio', { name: 'Invalid metric value' }).check();
  await expect(page.getByText('Accepted by schema.', { exact: true })).toBeVisible();

  await openChapter(page, 'recovery-verification');
  await expect(page.getByRole('status')).toContainText('pass');
  await page.getByRole('radio', { name: 'Fail', exact: true }).check();
  await expect(page.getByRole('status')).toContainText('Aligned post-fix evidence remains degraded');
  await page.getByRole('radio', { name: 'Partial', exact: true }).check();
  await expect(page.getByRole('status')).toContainText('without sustained recovery');
  await page.getByRole('radio', { name: 'Inconclusive', exact: true }).check();
  await expect(page.getByRole('status')).toContainText('inconclusive');
  await page.locator('#interactive-windows').screenshot({ path: screenshots + '/docs-recovery-chart.png' });

  await openChapter(page, 'replay');
  await page.getByRole('radio', { name: '11:18 UTC' }).check();
  await expect(page.getByRole('status')).toContainText('Diagnosis withheld');
  await page.getByRole('radio', { name: '11:19 UTC' }).check();
  await expect(page.getByRole('status')).toContainText('Deployment regression');
  await page.getByRole('checkbox', { name: 'Temporarily exclude trace T1' }).check();
  await expect(page.getByRole('status')).toContainText('Diagnosis withheld');
  await page.locator('#replay-lab').screenshot({ path: screenshots + '/docs-replay-example.png' });

  await openChapter(page, 'api-reference', 'recovery-endpoint');
  await page.getByRole('button', { name: 'Copy POST /investigations/:id/recovery request' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('/recovery');
  await expect(page.getByRole('status').filter({ hasText: 'Copied' })).toBeVisible();
  await page.getByRole('radio', { name: 'JavaScript fetch' }).nth(2).check();
  await expect(page.locator('#recovery-endpoint pre').first()).toContainText('await fetch');

  await openChapter(page, 'incident-intelligence-evaluation');
  await expect(page.getByRole('table', { name: 'Same v4 candidate pools and evidence for each comparator' })).toContainText('76.83% · 13,288/17,296');
  await expect(page.getByRole('table', { name: /V4 metric handbook/ })).toContainText('Unmeasured');
});
