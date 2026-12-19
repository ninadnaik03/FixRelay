import 'dotenv/config';
import { test, expect } from 'playwright/test';
import { createServer } from 'vite';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { app } from '../server/src/app.js';
import { connectDatabase, disconnectDatabase } from '../server/src/db.js';
import { seedScenarios, scenarios } from '../server/src/seed/scenarios.js';

test.describe.configure({ mode: 'serial' });
let apiServer;
let vite;
let base;
const title = 'Browser regression ' + Date.now();
const screenshots = process.env.FIXRELAY_SCREENSHOTS || 'test-results/screenshots';

test.beforeAll(async () => {
  if (!process.env.MONGODB_TEST_URI) throw new Error('MONGODB_TEST_URI is required');
  const uri = new URL(process.env.MONGODB_TEST_URI);
  const testDatabase = uri.pathname.slice(1);
  if (!testDatabase || testDatabase === 'fixrelay' || !/test/i.test(testDatabase)) throw new Error('MONGODB_TEST_URI must name an isolated test database');
  uri.pathname = '/' + testDatabase + '_browser_' + randomUUID().replaceAll('-', '');
  await connectDatabase(uri.toString());
  apiServer = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => apiServer.once('listening', resolve));
  const port = apiServer.address().port;
  vite = await createServer({ configFile: 'client/vite.config.js', root: 'client', server: { host: '127.0.0.1', port: 0, proxy: { '/api': 'http://127.0.0.1:' + port } } });
  await vite.listen();
  base = vite.resolvedUrls.local[0];
  await mkdir(screenshots, { recursive: true });
});

test.afterAll(async () => {
  if (vite) await vite.close();
  if (apiServer) await new Promise((resolve) => apiServer.close(resolve));
  await disconnectDatabase();
});

test('genuinely empty isolated database has an actionable overview', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(base);
  await expect(page.getByText('No investigations yet. Create one to begin.')).toBeVisible();
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Overview' }).click();
  await expect(page.getByRole('heading', { name: 'Start with an investigation' })).toBeVisible();
  await page.screenshot({ path: screenshots + '/empty-overview-1440.png', fullPage: true });
  await page.getByRole('button', { name: 'Create investigation' }).click();
  await expect(page.getByRole('dialog', { name: 'New investigation' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'New investigation' })).toHaveCount(0);
});

test('workspace navigation, filters, details and screenshots', async ({ page }) => {
  test.setTimeout(120000);
  await seedScenarios();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(base);
  await expect(page.getByRole('heading', { name: 'Investigations', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  for (const scenario of scenarios) await expect(page.getByRole('button', { name: new RegExp(scenario.title) })).toBeVisible();
  await page.screenshot({ path: screenshots + '/workspace-1440.png', fullPage: true });
  await page.setViewportSize({ width: 1920, height: 1080 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  await page.screenshot({ path: screenshots + '/workspace-1920.png', fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('region', { name: 'Investigation list' }).getByRole('button', { name: new RegExp(scenarios[0].title) }).click();
  await expect(page.getByRole('heading', { name: scenarios[0].title })).toBeVisible();
  await page.getByRole('tab', { name: 'Evidence' }).click();
  await expect(page.getByRole('article').getByText('S1-M1')).toBeVisible();
  await page.screenshot({ path: screenshots + '/detail-evidence.png', fullPage: true });
  await page.getByRole('tab', { name: 'Code changes' }).click();
  await expect(page.getByRole('heading', { name: 'CodeZero handoff' })).toBeVisible();
  await page.screenshot({ path: screenshots + '/detail-code-changes.png', fullPage: true });
  await page.getByRole('tab', { name: 'Recovery' }).click();
  await expect(page.locator('.pass')).toBeVisible();
  await page.screenshot({ path: screenshots + '/detail-recovery.png', fullPage: true });
  await page.getByRole('tab', { name: 'Overview' }).click();
  await page.screenshot({ path: screenshots + '/detail-overview.png', fullPage: true });
  await page.getByRole('textbox', { name: 'Search investigations' }).fill('no matching incident');
  await expect(page.getByText('No investigations match these filters.')).toBeVisible();
  await page.getByRole('textbox', { name: 'Search investigations' }).fill('');
  await page.getByRole('combobox', { name: 'Filter status' }).selectOption('resolved');
  await expect(page.getByText('No investigations match these filters.')).toBeVisible();
  await page.getByRole('combobox', { name: 'Filter status' }).selectOption('all');
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Overview' }).click();
  await expect(page.getByRole('heading', { name: 'Recently updated' })).toBeVisible();
  await page.screenshot({ path: screenshots + '/overview.png', fullPage: true });
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Documentation' }).click();
  await expect(page.getByRole('heading', { name: 'From incident to resolution.' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Documentation chapters' })).toBeVisible();
  await page.getByRole('button', { name: 'Synthetic benchmark' }).click();
  await expect(page.getByRole('heading', { name: 'Synthetic benchmark' })).toBeVisible();
  await expect(page.getByText('held-out synthetic scenarios', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Incident intelligence evaluation' }).click();
  await expect(page.getByRole('heading', { name: 'Incident intelligence evaluation' })).toBeVisible();
  await expect(page.getByText(/100,000 synthetic incidents/)).toBeVisible();
  await expect(page.getByText(/88.2%/)).toBeVisible();
  await page.getByRole('button', { name: 'Introduction' }).click();
  await page.screenshot({ path: screenshots + '/documentation.png', fullPage: true });
  await page.setViewportSize({ width: 768, height: 1024 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  await page.screenshot({ path: screenshots + '/documentation-768.png', fullPage: true });
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Investigations' }).click();
  await page.screenshot({ path: screenshots + '/workspace-768.png', fullPage: true });
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Documentation' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  await page.screenshot({ path: screenshots + '/documentation-mobile.png', fullPage: true, animations: 'disabled' });
  await page.getByRole('navigation', { name: 'Documentation chapters' }).getByRole('button', { name: 'API reference' }).click();
  await expect(page.getByText('POST /investigations/:id/recovery')).toBeVisible();
  await page.screenshot({ path: screenshots + '/documentation-api-mobile.png', fullPage: true, animations: 'disabled' });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Investigations' }).click();
  await page.getByRole('region', { name: 'Investigation list' }).getByRole('button', { name: new RegExp(scenarios[0].title) }).click();
  await page.locator('.list').evaluate((element) => { element.scrollTop = 0; });
  await page.screenshot({ path: screenshots + '/workspace-mobile.png', fullPage: true, animations: 'disabled' });
  expect(errors).toEqual([]);
});

test('create, evidence, copy and recovery', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(base);
  await page.getByRole('button', { name: 'New investigation' }).click();
  await page.getByPlaceholder('Incident title').fill(title);
  await page.getByPlaceholder('Service').fill('checkout');
  await page.getByPlaceholder('Environment').fill('staging');
  await page.getByRole('button', { name: 'Create investigation' }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await page.getByRole('tab', { name: 'Evidence' }).click();
  for (const value of [5, 8]) {
    await page.getByRole('region', { name: 'Investigation detail' }).getByRole('button', { name: '+ Add evidence' }).click();
    await page.getByPlaceholder('Source').fill('browser check');
    await page.locator('input[name="observedAt"]').fill('2026-12-18T10:00');
    await page.getByPlaceholder('Provenance URL or note').fill('browser regression');
    await page.locator('textarea[name="payload"]').fill(JSON.stringify({ name: 'errors', value, unit: '%', window: '10m' }));
    await page.getByRole('dialog').getByRole('button', { name: 'Add evidence' }).click();
  }
  await expect(page.getByRole('heading', { name: 'Incident intelligence' })).toBeVisible();
  await expect(page.getByText('Evidence graph:', { exact: false })).toBeVisible();
  await page.getByRole('tab', { name: 'Overview' }).click();
  await expect(page.locator('.conflict')).toContainText('Conflicting values for errors');
  await page.getByRole('tab', { name: 'Code changes' }).click();
  await page.getByRole('button', { name: 'Copy prompt' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Observed facts');
  await page.getByRole('tab', { name: 'Recovery' }).click();
  await page.getByRole('button', { name: 'Classify recovery' }).click();
  for (const [name, value] of [['metric', 'errors'], ['unit', '%'], ['before', '8'], ['after', '1'], ['threshold', '2'], ['beforeWindow', 'before'], ['afterWindow', 'after']]) await page.locator('[name="' + name + '"]').fill(value);
  await page.getByRole('dialog').getByRole('button', { name: 'Classify recovery' }).click();
  await expect(page.locator('.pass')).toBeVisible();
});

test('persisted intelligence, graph, verified code and aggregate recovery', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const created = await page.request.post(base + 'api/investigations', { data: { title: `Browser intelligence ${Date.now()}`, service: 'checkout', environment: 'staging', synthetic: true } });
  expect(created.status()).toBe(201);
  const item = await created.json();
  const add = async (type, observedAt, payload) => {
    const response = await page.request.post(base + `api/investigations/${item._id}/evidence`, { data: { type, observedAt, payload, source: 'synthetic browser fixture', provenance: 'browser test', service: 'checkout', environment: 'staging' } });
    expect(response.status()).toBe(201);
    return response.json();
  };
  const deploy = await add('deploy', '2026-01-01T10:00:00Z', { release: 'r1' });
  const degraded = await add('metric', '2026-01-01T10:10:00Z', { name: 'errors', value: 8, baseline: 1, unit: '%', window: 'before' });
  const recovered = await add('metric', '2026-01-01T11:00:00Z', { name: 'errors', value: 1, baseline: 1, unit: '%', window: 'after' });
  const log = await add('log', '2026-01-01T10:05:00Z', { message: 'New worker rejects legacy request format' });
  expect((await page.request.post(base + `api/investigations/${item._id}/hypotheses`, { data: { text: 'Deploy regression', service: 'checkout', environment: 'staging', supportingEvidenceIds: [deploy.id, degraded.id, log.id] } })).status()).toBe(201);
  const sha = 'a'.repeat(40);
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({ status: 200, ok: true, json: async () => ({ sha, html_url: 'https://github.com/example/repo/commit/' + sha, commit: { message: 'Fix checkout' }, files: [{ filename: 'src/checkout.js', status: 'modified', patch: '@@ -1 +1 @@' }] }) });
    expect((await page.request.post(base + `api/investigations/${item._id}/deployments`, { data: { owner: 'example', repo: 'repo', sha } })).status()).toBe(201);
  } finally { globalThis.fetch = originalFetch; }
  expect((await page.request.post(base + `api/investigations/${item._id}/recovery`, { data: { service: 'checkout', environment: 'staging', metric: 'errors', unit: '%', before: 8, after: 1, threshold: 2, direction: 'below', beforeWindow: 'before', afterWindow: 'after', evidenceIds: [degraded.id, recovered.id] } })).status()).toBe(201);
  await page.goto(base + '#' + item._id);
  await expect(page.getByRole('heading', { name: item.title })).toBeVisible();
  await page.getByRole('tab', { name: 'Evidence' }).click();
  await expect(page.getByText('Leading hypothesis: Deploy regression', { exact: false })).toBeVisible();
  await page.getByText('Ranked hypotheses and score breakdown').click();
  await expect(page.getByText('Linked diagnostic observation', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('Evidence graph:', { exact: false })).toContainText('relationships');
  await expect(page.locator('.intelligence > p').filter({ hasText: 'Deploy preceded degradation' })).toBeVisible();
  await page.getByText('Evidence graph relationships').click();
  await expect(page.locator('.intelligence details').getByText('inferred', { exact: true }).first()).toBeVisible();
  await page.screenshot({ path: screenshots + '/intelligence-evidence.png', fullPage: true });
  await page.reload();
  await page.getByRole('tab', { name: 'Code changes' }).click();
  await expect(page.getByText('src/checkout.js', { exact: true })).toBeVisible();
  await expect(page.getByText('Verified code references', { exact: false })).toBeVisible();
  await page.screenshot({ path: screenshots + '/intelligence-code.png', fullPage: true });
  await page.getByRole('tab', { name: 'Recovery' }).click();
  await expect(page.getByText('Overall recovery:', { exact: false })).toContainText('pass');
  await expect(page.getByText('Legacy threshold pass without statistical verification', { exact: false })).toBeVisible();
  await page.screenshot({ path: screenshots + '/intelligence-recovery.png', fullPage: true });
  const graph = await (await page.request.get(base + `api/investigations/${item._id}/graph`)).json();
  expect(graph.edges.some((edge) => edge.type === 'inferred' && edge.evidenceIds.includes(deploy.id))).toBe(true);
  expect(graph.nodes.some((node) => node.type === 'changed-file')).toBe(true);
  await page.getByRole('tab', { name: 'Replay' }).click();
  const replay = page.getByRole('region', { name: 'Incident replay' });
  await expect(replay.getByText('Leading hypothesis: Deploy regression')).toBeVisible();
  await replay.getByLabel('Temporarily exclude observation').selectOption(log.id);
  await expect(replay.getByText('Recommendation withheld:', { exact: false })).toBeVisible();
  await replay.getByRole('button', { name: 'Reset replay' }).click();
  await expect(replay.getByText('Leading hypothesis: Deploy regression')).toBeVisible();
  await replay.getByRole('slider', { name: 'Replay time' }).press('Home');
  await expect(replay.getByText('1 available observation.', { exact: true })).toBeVisible();
  await expect(replay.getByText('Recovery at this step:', { exact: false })).toContainText('inconclusive');
  for (const width of [390, 768, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(replay.getByRole('slider', { name: 'Replay time' })).toBeVisible();
  }
  const exported = await page.request.get(base + 'api/investigations/' + item._id + '/export?format=markdown');
  expect(await exported.text()).toContain('src/checkout.js');
});

test('open-set abstention names a missing cause and offers manual collection in the mobile workspace', async ({ page }) => {
  const created = await page.request.post(base + 'api/investigations', { data: { title: 'Missing candidate browser case', service: 'checkout', environment: 'staging', synthetic: true } });
  expect(created.status()).toBe(201);
  const item = await created.json();
  const path = base + 'api/investigations/' + item._id;
  const candidate = await page.request.post(path + '/hypotheses', { data: { text: 'Checkout timeout policy', category: 'configuration', service: 'checkout' } });
  expect(candidate.status()).toBe(201);
  for (const [minute, service, source, signal] of [
    [1, 'checkout', 'configuration monitor', 'configuration'], [2, 'worker', 'worker runtime', 'capacity'], [3, 'worker', 'backlog probe', 'capacity']
  ]) {
    const observedAt = '2026-01-01T10:0' + minute + ':00Z';
    const added = await page.request.post(path + '/evidence', { data: { service, environment: 'staging', type: 'log', observedAt,
      eventTime: observedAt, source, provenance: 'isolated browser source',
      payload: { mode: 'local', incidentSignal: signal, status: 'error', trust: 'primary', independenceKey: source } } });
    expect(added.status()).toBe(201);
  }
  const diagnosis = await (await page.request.get(path + '/intelligence')).json();
  expect(diagnosis.hypotheses.method).toBe('open-set v4');
  expect(diagnosis.hypotheses.status).toBe('suspected_missing_cause');
  expect(diagnosis.acquisition[0].service).toBe('worker');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + '#' + item._id);
  await page.getByRole('tab', { name: 'Evidence' }).click();
  await expect(page.getByText('Suspected missing root cause.', { exact: true })).toBeVisible();
  const collection = page.getByRole('region', { name: 'Recommended evidence' });
  await expect(collection.getByText('worker', { exact: true }).first()).toBeVisible();
  await expect(collection.getByText('Collection is manual.', { exact: false }).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const exported = await page.request.get(path + '/export?format=markdown');
  expect(await exported.text()).toContain('Unexplained diagnostics');
});

test('mobile layouts have no horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base);
  await expect(page.getByRole('heading', { name: 'Investigations', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Open navigation' })).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Documentation' }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
});

