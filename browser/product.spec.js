import { test, expect } from 'playwright/test';
import { createServer } from 'vite';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

let vite, base;
const screenshots = process.env.FIXRELAY_SCREENSHOTS || 'test-results/screenshots';
const widths = [320, 360, 375, 390, 412, 430, 768, 820, 900, 1024, 1280, 1366, 1440, 1920];

test.beforeAll(async () => {
  vite = await createServer({ configFile: 'client/vite.config.js', root: 'client', cacheDir: '../test-results/.vite-product', server: { host: '127.0.0.1', port: 0, proxy: {} } });
  await vite.listen();
  base = vite.resolvedUrls.local[0];
  await mkdir(screenshots, { recursive: true });
});
test.afterAll(async () => { await vite?.close(); });

test('brand lockup, portfolio navigation and back-to-top work across breakpoints', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(base);
  await expect(page.locator('.brand-lockup small')).toHaveText('Built for Frigga Cloud Labs');
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Portfolio' })).toHaveAttribute('href', 'https://ninadnaik.dev/');
  await page.setViewportSize({ width: 900, height: 900 });
  await expect(page.getByRole('button', { name: 'Open navigation' })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.hero h1 span')).toHaveCount(2);
  await expect(page.locator('.hero-accent span')).toHaveCount(2);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  const menu = page.getByRole('navigation', { name: 'Mobile navigation' });
  await expect(menu.getByRole('link', { name: 'Portfolio' })).toHaveAttribute('href', 'https://ninadnaik.dev/');
  await page.keyboard.press('Escape');
  await page.locator('#product').scrollIntoViewIfNeeded();
  const top = page.getByRole('button', { name: 'Back to top' });
  await expect(top).toBeVisible();
  await top.click();
  await expect(page.locator('#main')).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('homepage is composed responsively with reduced motion and offline research', async ({ page }) => {
  test.setTimeout(90000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 920 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(base);
  await expect(page.getByRole('heading', { name: 'Incidents, understood.' })).toBeVisible();
  const demo = page.getByRole('figure', { name: 'Synthetic FixRelay demonstration' });
  await expect(demo).toHaveAttribute('data-running', 'false');
  await page.screenshot({ path: screenshots + '/product-home-desktop.png' });
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(page.getByRole('heading', { name: 'Incidents, understood.' })).toBeVisible();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: screenshots + '/product-home-mobile.png' });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  const nav = page.getByRole('navigation', { name: 'Mobile navigation' });
  await expect(nav).toBeVisible();
  await page.screenshot({ path: screenshots + '/product-mobile-navigation.png' });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Open navigation' })).toBeFocused();
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await nav.getByRole('link', { name: 'Product' }).click();
  await expect(nav).not.toBeVisible();
  await expect(page).toHaveURL(/#product$/);
  await expect(page.getByRole('heading', { name: 'Turn incidents into durable fixes.' })).toBeVisible();
  await page.locator('#product').screenshot({ path: screenshots + '/product-features.png' });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await nav.getByRole('link', { name: 'Benchmarks' }).click();
  const table = page.getByRole('table', { name: 'FixRelay v4 evaluated metrics and research targets' });
  await expect(table).toBeVisible();
  const top = table.getByRole('row').filter({ has: page.getByText('Top-1', { exact: true }) });
  await expect(top).toContainText('76.83%');
  await expect(top).toContainText('13,288 / 17,296');
  await expect(top).toContainText('Missed');
  await top.getByText('Top-1', { exact: true }).click();
  await expect(top.getByText('How often the actual listed cause was ranked first.')).toBeVisible();
  await expect(table.getByRole('row').filter({ hasText: 'Handoff citation validity' })).toContainText('Unmeasured');
  const chart = page.getByRole('group', { name: 'Omitted-cause rejection chart' });
  const point = chart.getByRole('button', { name: 'PR #5, Rejection, 87.87%' });
  await point.focus(); await page.keyboard.press('Enter');
  await expect(point).toBeFocused();
  await page.setViewportSize({ width: 1440, height: 900 });
  await table.screenshot({ path: screenshots + '/product-research-matrix.png' });
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Docs' }).click();
  await page.getByLabel('Documentation topics').selectOption('api-reference');
  await expect(page.getByRole('heading', { name: 'API reference' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'From incident to resolution.' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/#benchmarks$/);
  expect(errors).toEqual([]);
});

test('video walkthrough opens on demand and fits mobile and desktop', async ({ page }) => {
  const preview = 'https://drive.google.com/file/d/1omh8aB-3RHfbj5dgq3o7oOXGB4IgbjHh/preview';
  await page.route(preview, (route) => route.fulfill({ contentType: 'text/html', body: '<title>Video player</title><p>Video player</p>' }));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(base);
  const card = page.getByRole('region', { name: 'FixRelay video walkthrough' });
  const stage = card.locator('.walkthrough-stage');
  const player = card.locator('iframe');
  const play = card.getByRole('button', { name: 'Play FixRelay video walkthrough' });
  await expect(play).toBeVisible();
  const poster = card.locator('.walkthrough-poster');
  await expect(poster).toHaveAttribute('src', /fixrelay-walkthrough-thumbnail-e29224b7c8de\.webp$/);
  await expect.poll(() => poster.evaluate((image) => image.complete && image.naturalWidth === 1280 && image.naturalHeight === 720)).toBe(true);
  await expect(player).toHaveCount(0);
  await expect(card.getByRole('link', { name: 'Open in Google Drive' })).toHaveAttribute('href', preview.replace('/preview', '/view?usp=sharing'));
  for (const width of [320, 390, 768, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await card.scrollIntoViewIfNeeded();
    const demo = await page.getByRole('figure', { name: 'Synthetic FixRelay demonstration' }).boundingBox();
    const box = await card.boundingBox();
    const frame = await stage.boundingBox();
    expect(box.y).toBeGreaterThan(demo.y + demo.height);
    expect(Math.abs(box.x - demo.x)).toBeLessThan(2);
    expect(Math.abs(box.width - demo.width)).toBeLessThan(2);
    expect(Math.abs(frame.width / frame.height - 16 / 9)).toBeLessThan(0.02);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await play.focus();
  await page.keyboard.press('Enter');
  await expect(player).toHaveAttribute('src', preview);
  await expect(player).toHaveAttribute('allowfullscreen', '');
  await expect(player.contentFrame().getByText('Video player')).toBeVisible();
  await expect(play).toHaveCount(0);
  const frame = await player.boundingBox();
  const container = await stage.boundingBox();
  expect(frame).toEqual(container);
});

test('native walkthrough requests media only after play and starts inline on mobile', async ({ page }) => {
  const nativeServer = await createServer({ configFile: 'client/vite.config.js', root: 'client', cacheDir: '../test-results/.vite-native-walkthrough', define: { 'import.meta.env.VITE_WALKTHROUGH_VIDEO_URL': JSON.stringify('/native-playback.webm') }, server: { host: '127.0.0.1', port: 0, proxy: {} } });
  await nativeServer.listen();
  try {
    let requests = 0;
    const fixture = fileURLToPath(new URL('./fixtures/native-playback.webm', import.meta.url));
    await page.route('**/native-playback.webm', (route) => {
      requests++;
      return route.fulfill({ path: fixture, contentType: 'video/webm' });
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(nativeServer.resolvedUrls.local[0]);
    const card = page.getByRole('region', { name: 'FixRelay video walkthrough' });
    const player = card.locator('video');
    const play = card.getByRole('button', { name: 'Play FixRelay video walkthrough' });
    await card.scrollIntoViewIfNeeded();
    await expect(player).not.toHaveAttribute('src', /.+/);
    expect(requests).toBe(0);
    await play.click();
    await expect.poll(() => player.evaluate((video) => video.currentTime)).toBeGreaterThan(0);
    await expect(play).toHaveCount(0);
    expect(requests).toBeGreaterThan(0);
    await expect(player).toHaveAttribute('playsinline', '');
    await expect(player).toHaveAttribute('controls', '');
    expect(await player.boundingBox()).toEqual(await card.locator('.walkthrough-stage').boundingBox());
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally { await nativeServer.close(); }
});

test('demo progresses through every scene, loops, restarts and never contacts the API', async ({ page }) => {
  test.setTimeout(75000);
  await page.setViewportSize({ width: 1260, height: 950 });
  const api = [];
  page.on('request', (request) => { if (new URL(request.url()).pathname.startsWith('/api/')) api.push(request.method()); });
  const start = Date.UTC(2026, 0, 20, 11);
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start + 10000);
  await page.goto(base);
  const demo = page.getByRole('figure', { name: 'Synthetic FixRelay demonstration' });
  await expect(demo).toHaveAttribute('data-running', 'true');
  const stages = [['opened', 5150], ['collection', 4200], ['dependencies', 4800], ['diagnosis', 4600],
    ['abstention', 5100], ['handoff', 5400], ['recovery', 4600], ['replay', 6200], ['detected', 5000]];
  for (const [name, duration] of [...stages, ...stages]) {
    await page.clock.runFor(Math.round(duration / 1.16));
    await expect(demo).toHaveAttribute('data-demo-scene', name);
    if (['dependencies', 'handoff', 'recovery', 'replay'].includes(name) && await demo.getAttribute('data-demo-loop') === '0') {
      await demo.screenshot({ path: screenshots + '/demo-' + name + '.png' });
    }
  }
  await expect(demo).toHaveAttribute('data-demo-loop', '2');
  await page.locator('#product').evaluate((element) => element.scrollIntoView({ block: 'end', behavior: 'instant' }));
  await expect(demo).toHaveAttribute('data-running', 'false');
  await page.clock.runFor(12000);
  await expect(demo).toHaveAttribute('data-demo-scene', 'detected');
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.getByRole('link', { name: 'Watch demo' }).click();
  await expect(demo).toHaveAttribute('data-demo-loop', '0');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.demo-pointer svg')).not.toBeVisible();
  await page.clock.runFor(6000);
  await expect(demo).toHaveAttribute('data-demo-scene', 'opened');
  await expect(page.locator('.touch-mark')).toBeVisible();
  await page.clock.runFor(32850);
  await expect(demo).toHaveAttribute('data-demo-loop', '1');
  expect(api).toEqual([]);
});

test('replay and graph latency fill their rows and the chart compares selected workloads', async ({ page }) => {
  test.setTimeout(65000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(base + '#benchmarks');
  const replay = page.locator('.feature-replay');
  const latency = page.locator('.graph-latency');
  const insights = latency.getByRole('group', { name: 'Selected workload performance' });
  await expect(insights).toContainText('25,000 observations');
  await expect(insights).toContainText('191.77 ms');
  await expect(insights).toContainText('356.56 ms');
  await expect(insights).toContainText('46.2% lower');

  for (const width of [390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const layout = await page.evaluate(() => {
      const rect = (s) => document.querySelector(s).getBoundingClientRect().toJSON();
      const unfilledRows = ['.feature-grid', '.research-visuals', '.research-counts'].flatMap((selector) => {
        const grid = document.querySelector(selector);
        const right = grid.getBoundingClientRect().right - grid.clientLeft;
        const rows = new Map();
        for (const child of grid.children) {
          const box = child.getBoundingClientRect();
          rows.set(box.top, Math.max(rows.get(box.top) ?? 0, box.right));
        }
        return [...rows.values()].filter((edge) => edge < right - 2);
      });
      return { unfilledRows, replay: rect('.feature-replay'), handoff: rect('.feature-handoff'), replayText: rect('.feature-replay > div:first-child'),
        timeline: rect('.mini-replay'), graph: rect('.graph-latency'), plot: rect('.graph-latency > svg'), insights: rect('.latency-insights'), matrix: rect('.matrix-frame'), scrollWidth: document.documentElement.scrollWidth };
    });
    expect(layout.scrollWidth).toBeLessThanOrEqual(width);
    expect(layout.unfilledRows).toEqual([]);
    expect(layout.replay.width).toBeCloseTo(layout.handoff.width);
    expect(layout.graph.left).toBeCloseTo(layout.matrix.left);
    expect(layout.graph.width).toBeCloseTo(layout.matrix.width);
    if (width === 390) {
      expect(layout.timeline.top).toBeGreaterThanOrEqual(layout.replayText.bottom);
      expect(layout.timeline.width).toBeCloseTo(layout.replayText.width);
      expect(layout.insights.top).toBeGreaterThanOrEqual(layout.plot.bottom);
      expect(layout.insights.width).toBeCloseTo(layout.plot.width);
    } else {
      expect(layout.timeline.left).toBeGreaterThan(layout.replayText.right);
      expect(layout.timeline.width / (layout.timeline.width + layout.replayText.width)).toBeCloseTo(.59, 2);
      expect(layout.insights.left).toBeGreaterThan(layout.plot.right);
      expect(layout.plot.width / (layout.plot.width + layout.insights.width)).toBeCloseTo(.65, 2);
    }
    await replay.screenshot({ path: screenshots + '/product-replay-' + width + '.png' });
    await latency.screenshot({ path: screenshots + '/product-graph-latency-' + width + '.png' });
  }

  const tenThousand = latency.getByRole('button', { name: 'PR #5, 10k, 123.6 ms' });
  await tenThousand.hover();
  await expect(insights).toContainText('10,000 observations');
  await expect(insights).toContainText('135.37 ms');
  await expect(insights).toContainText('123.57 ms');
  await expect(insights).toContainText('9.5% higher');
  await page.setViewportSize({ width: 390, height: 844 });
  const largest = latency.getByRole('button', { name: 'PR #5, 25k, 356.6 ms' });
  await largest.focus();
  await page.keyboard.press('Enter');
  await expect(largest).toHaveAttribute('aria-pressed', 'true');
  await expect(insights).toContainText('46.2% lower');
});

test('feature replay advances evidence and diagnosis through the four events', async ({ page }) => {
  await page.clock.install();
  await page.goto(base);
  const replay = page.locator('.mini-replay');
  await replay.evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect(replay).toHaveAttribute('data-running', 'true');
  for (const [event, evidence, diagnosis] of [
    ['Deployment', 'Release r42 recorded', 'Diagnosis withheld'],
    ['Latency spike', 'p95 latency reached 2.4 s', 'awaiting a corroborating trace'],
    ['Rollback', 'Rollback applied', 'recovery pending'],
    ['Recovery', 'p95 latency settled at 720 ms', 'recovery verified'],
  ]) {
    await expect(replay.locator('[aria-current="step"]')).toContainText(event);
    await expect(replay.locator('.demo-record')).toContainText(evidence);
    await expect(replay.locator('small')).toContainText(diagnosis);
    await page.clock.runFor(1180);
  }
  await expect(replay.locator('[aria-current="step"]')).toContainText('Deployment');
});

test('lower features pause offscreen and respect the animation control', async ({ page }) => {
  await page.goto(base);
  const evidence = page.locator('.mini-evidence');
  await evidence.scrollIntoViewIfNeeded();
  await expect(evidence).toHaveAttribute('data-running', 'true');
  await page.getByRole('button', { name: 'Pause animations' }).click();
  await expect(evidence).toHaveAttribute('data-running', 'false');
  await page.getByRole('button', { name: 'Resume animations' }).click();
  await evidence.scrollIntoViewIfNeeded();
  await expect(evidence).toHaveAttribute('data-running', 'true');
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(evidence).toHaveAttribute('data-running', 'false');
});

test('workspace entry shows a recoverable API error when the backend is unavailable', async ({ page }) => {
  await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: { message: 'Workspace API unavailable' } } }));
  await page.goto(base);
  await page.getByRole('main').getByRole('link', { name: 'Open workspace' }).click();
  await expect(page.getByRole('heading', { name: 'Investigations', exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('Workspace API unavailable');
  await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Incidents, understood.' })).toBeVisible();
});

test('static hosting rewrite is reported as an unavailable workspace API', async ({ page }) => {
  await page.route('**/api/investigations', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<html>Static fallback</html>' }));
  await page.goto(base + '#/workspace');
  await expect(page.getByRole('alert')).toContainText('Workspace API unavailable');
  await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible();
});

test('V5 explorer switches synthetic populations and diagnoses a local fixture', async ({ page, request }) => {
  const apiRequests = [];
  page.on('request', (entry) => { if (new URL(entry.url()).pathname.includes('/api/')) apiRequests.push(entry.url()); });
  await page.goto(base + '#/benchmark-v5');
  await expect(page.getByRole('heading', { name: 'V5 synthetic benchmark' })).toBeVisible();
  await expect(page.getByText('125,000', { exact: true })).toBeVisible();
  await page.getByLabel('Evaluation split').selectOption('final');
  await expect(page.getByText('100,000', { exact: true })).toBeVisible();
  const fixture = await request.get(new URL('assets/v5-telemetry-example.json', base).href);
  expect(fixture.ok()).toBe(true);
  await page.getByLabel('Select telemetry JSON').setInputFiles({ name: 'example.json', mimeType: 'application/json', buffer: await fixture.body() });
  await expect(page.getByRole('heading', { name: /Diagnosis (accepted|withheld)/ })).toBeVisible();
  expect(apiRequests).toHaveLength(0);
});
