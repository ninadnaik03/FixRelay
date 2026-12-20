# Product experience verification

The public homepage follows the approved charcoal, ivory and peach design. It keeps the supplied copy, the existing cube mark, a centred serif accent, line-art illustrations and the embedded incident frame. The workspace uses the same palette with horizontal navigation, a separate investigation list, real measures, an evidence-linked diagnosis and the incident timeline. It keeps the visual distinction between a statistically verified recovery and a legacy threshold pass.

The public URLs are `/#home`, `/#product`, `/#demo` and `/#benchmarks`. The operational list is at `/#/workspace`, with an overview at `/#/workspace/overview` and individual investigations at `/#/workspace/<id>`. Old `/#<id>` links still work. Documentation topics are individually addressable under `/#/docs`. The workspace, documentation and research chunks load separately.

## Autonomous demonstration

Each 38.5-second loop alternates between a checkout deployment regression and a search dependency failure. A single elapsed-time clock per visible demonstration derives its current scene from a deterministic timeline. React updates on a bounded interval. CSS and SVG render the transitions, and the browser's animation API moves the cursor or touch marker to measured element positions. Intersection and visibility observers stop elapsed-time updates when a demo is offscreen or the document is hidden. Reduced motion presents readable snapshots. The public pause setting persists in the browser.

1. Detect degradation and show the deployment marker.
2. Open the investigation and reveal its evidence count.
3. Add logs, metrics, traces and deployment observations.
4. Trace the directed dependency path.
5. Rank competing causes with evidence points and citations.
6. Revisit a sparse snapshot, request an independent trace and update the diagnosis.
7. Inspect synthetic changed files and prepare a Code0 handoff.
8. Show the intervention, measured post-fix observations and recovery outcome.
9. Replay the evidence available at earlier moments.

Vite evaluates the demo fixture scores with FixRelay’s existing reasoning engine. It bundles compact scores, fixtures and timeline code. The browser demonstration has no operational API, database or GitHub integration. Its recovery visuals are scripted from synthetic measurements rather than written to an investigation.

## Evaluation display

The build projects the frozen v4 manifest, target matrix, clean challenge and final results, fixed stress panel, exploratory jitter panel, performance sweeps and external check into a compact client module. The data projection rejects mismatches between full-precision challenge scores and the published target rows. A regression test checks core counts, denominators and the unmeasured handoff citation metric. Challenge metrics and exploratory panels identify their own populations. V1, v2 and v3 remain available in the docs.

The matrix reports 76.83% listed-cause Top-1 (13,288/17,296), 88.21% selective accuracy (11,512/13,050), 65.25% coverage (13,050/20,000), and 92.34% omitted-cause rejection (2,497/2,704). The 25% missing-observation recovery macro-F1 is 0.8552 on the fixed 1,000-incident panel. Nine external metric-only cases were eligible and FixRelay accepted zero.

## Visual and interaction checks

Playwright captures the homepage, feature panels, benchmark matrix, workspace list and overview, populated investigation, evidence, code changes, recovery, replay, documentation and mobile navigation. Documentation and Code0 Usage screenshots are captured at 390, 768, 1440 and 1920 px; all 20 chapters are checked for overflow at 320, 390, 768, 1024, 1440 and 1920 px. The screenshot workspace uses a real API, an isolated database and labelled synthetic telemetry. Its recovery pass comes from the server assessment. The generated screenshots are ignored under `test-results/screenshots/`. The README includes two curated screenshots.

Homepage and populated workspace checks cover 320, 360, 375, 390, 412, 430, 768, 1024, 1280, 1440 and 1920 px. Regression checks cover mobile keyboard navigation and Escape, visible focus restoration, browser history, chart keyboard interaction, direct investigation links, evidence entry and focus, recovery, replay and handoffs. The demo regression advances through all nine scenes twice, tests restart and offscreen pause, and checks that no operational API requests occur. A separate production-preview observation exercises two real-time loops.

Measured palette contrast is 16.35:1 for ivory on the page, 10.57:1 for secondary text on the main card surface, 6.90:1 for muted text on that surface, and 12.01:1 for text on the peach CTA. The demo exposes one concise screen-reader description and does not announce each automatic update. Browser verification used Chromium. Lighthouse and browser-specific screen reader testing were outside this run.

## Performance observations

The current production build ships 256.09 kB of initial JavaScript (80.70 kB gzip) and 32.43 kB of initial CSS (8.09 kB gzip). Research, workspace, documentation and Code0 Usage are separate 7.26, 9.20, 37.87 and 4.13 kB gzip JavaScript chunks, respectively. The documentation CSS is a separate 2.39 kB gzip chunk. These are Vite output sizes from the local verification run, not transfer or runtime measurements. The client bundle contains a compact summary of the frozen measurements.

In an earlier production-preview observation, Chrome 159.0.8154.59 loaded the public page without a backend in fresh contexts with reduced motion and no network or CPU throttling. Each paint measurement was one local navigation. Observed blocking is the sum of long-task time beyond 50 ms in the initial observation, rather than a standardized Lighthouse TBT score. These paint measurements were not repeated after the documentation additions.

| Viewport | FCP | LCP | CLS | Observed blocking |
| --- | ---: | ---: | ---: | ---: |
| 1120 × 1000 | 720 ms | 720 ms | 0 | 7 ms |
| 390 × 844 | 252 ms | 252 ms | 0 | 0 ms |

At the previous playback rate, a real-time production preview passed through all nine scenes in 39.62 seconds on both desktop (1260 px) and mobile (390 px). At the original 44.7-second pace, the real-time observation saw all 18 scene transitions over two loops in 89.4 seconds, with zero API requests. Forced-GC JavaScript heap was approximately 2.62 MB near startup and 4.16 MB after two loops. This short observation includes page warm-up and is insufficient to characterize long-session memory growth.

## Development and verification

```powershell
npm.cmd ci
npm.cmd run dev
```

To run the public frontend without connecting to MongoDB, use `npm.cmd run dev --workspace client`. For operational workflows, configure `MONGODB_URI` in a local `.env`. Use a separate test URI in the following commands.

```powershell
$env:MONGODB_TEST_URI = 'mongodb://127.0.0.1:27017/h_fixrelay_test'
git diff --check
npm.cmd run lint
npm.cmd test -- --exclude server/test/startup.test.js --testTimeout 30000 --maxWorkers 2
npm.cmd run build
npm.cmd run test:browser
node benchmark/v4/integrity.js verify
```

The current handover run passed lint, build, git whitespace checks, 59 selected unit/API tests, all 15 browser tests, and a separate three-test documentation rerun after expanding screenshots. All five v4 split digests verified. The first unfiltered test attempt had two 5-second timeouts and rejected the uniquely named test database; a later attempt used a database name over MongoDB's 63-character limit. The final selected run passed with a short isolated database name. The startup test was excluded because it intentionally reads the root `.env` and connects to the operational MongoDB URI; it was not counted as passing. No benchmark was regenerated. The worktree diff for backend runtime code and historical benchmark files remains empty.

A separate local production-preview pass checked Introduction and Code0 Usage at 390, 768, 1440 and 1920 px with reduced motion. All eight navigations loaded without page errors or horizontal overflow. The 390 px benchmark table showed its per-cell mobile labels, and the architecture diagram rendered as a readable vertical layout. Those ten production screenshots are ignored under `test-results/screenshots/production-*.png`; they were visually inspected and are not part of the committed README images.

Documentation source links target the repository's `main` branch, so links to new source files will resolve after this work is merged. The Code0 development record and historical evaluation links retain their pinned revision links.

## Engineering quality sprint

After PR #7 merged, the `refactor/engineering-quality` branch was created from `723bc8c`. The previous product screenshots and approved CSS were left unchanged. The full isolated unit/API suite now includes startup: it passed 65/65 tests with a temporary env file and unique scratch MongoDB names. Browser checks passed 16/16, including a static-host rewrite that returns HTML in place of an API response. Lint, the default production build, `git diff --check`, all five v4 split digests, and the v4 evaluation seal passed. No benchmark generation or operational MongoDB write was performed. CI was updated but has not yet run on a remote PR.

The default build remained at 256.09 kB initial JavaScript (80.70 kB gzip) and 32.43 kB initial CSS (8.09 kB gzip). A separate `/fixrelay/` build emitted asset URLs under that path. Its local production preview loaded Home, Introduction, Code0 Usage and Workspace; the workspace showed an unavailable-API alert and requested `/fixrelay/api/investigations`, with no root `/api` request. This check establishes static routing and request scoping, not a deployed backend or pixel-level equivalence. Existing browser screenshots at 390, 768, 1440 and 1920 px were visually reviewed; no stylesheet or copy changed in this sprint.

## Frontend polish and source synchronisation

The approved source baseline was PR #7 (`71e819b`), carried forward through the engineering-quality branch. The live `/fixrelay/` page used a different hashed entry bundle and had attribution and a portfolio link placed awkwardly beneath and beside the logo. Vercel described `fixrelay-public` as an unconnected project with a build command of `FIXRELAY_BASE_PATH=/fixrelay/ npm run build --workspace client` and output directory `client/dist`. The live version was inspected at 390, 900 and 1440 px. A cold direct navigation to its documentation chapter rendered in 1.1 seconds in one local Chrome observation. An attempted click measurement timed out on the selector used by the probe, so the reported historical several-second Docs delay was not reproduced or assigned a single cause. Source and production still differ until an approved deployment replaces production.

The source implementation retains the PR #7 palette, copy, layout and flagship demonstration pace. It puts the assessment attribution inside the brand lockup, moves Portfolio into the right desktop actions and the mobile menu, switches to the mobile menu before navigation becomes cramped, and gives the phone headline and subtitle explicit balanced lines. An accessible back-to-top button appears after scrolling and restores focus to main content. Documentation and Code0 chunks remain lazy; pointer/focus intent and idle prefetch warm the Docs route. Failed chunk loading shows a retry that reloads the route. Lower feature demonstrations use shorter, staggered cycles with row, score, chart reveal, timeline and section transitions. Offscreen and user-paused motion remain suspended; reduced motion still disables transitions. No scoring or fixture data changed.

The `/fixrelay/` local production build changed initial JavaScript from 256.11 kB (80.71 kB gzip) to 259.13 kB (81.59 kB gzip), and initial CSS from 32.43 kB (8.09 kB gzip) to 35.09 kB (8.66 kB gzip). The documentation chunk remains separate at 37.88 kB gzip. On one unthrottled local Chrome preview, Docs click-to-heading measured 791 ms from a cold navigation and 444 ms after prefetch. An aborted documentation chunk showed the error state and recovered after Retry. These single runs are diagnostics, not latency distributions or mobile-network measurements.

Playwright checked the public page for horizontal overflow at 320, 360, 375, 390, 412, 430, 768, 820, 900, 1024, 1280, 1366, 1440 and 1920 px. Reduced-motion screenshots were captured under the ignored `test-results/polish-before/` and `test-results/polish-after/` directories; the final product tests captured mobile menu, feature, homepage and documentation views. Full verification passed 65/65 unit/API tests, 19/19 browser tests, lint, build and whitespace checks. Actual iPhone Safari was unavailable. The portfolio project card is developed in a separate source branch and is not part of this repository.

The first Vercel preview served the generated `index.html` only at `/`; `/fixrelay/` returned 404 because the project outputs files at the root while Vite emits subpath asset URLs. A `vercel.json` rewrite now maps the app route and asset path to the built files. On the corrected protected preview (`dpl_FDW36cBj5UMuAwJu5oUzT8rD2niN`), authenticated HTTP checks returned 200 for `/fixrelay/`, the initial JS/CSS/logo assets, both lazy Docs and Code0 chunks, and a rewritten app route. Vercel reported `READY`, `environment: preview`, and no production target. These are deployed route/asset checks; browser layout and interaction checks were performed against the equivalent local build. The preview requires Vercel authentication, and production remains unchanged.

## Public workspace incident

The static Vercel project had no production environment variables or deployed API, so `#/workspace` attempted `/fixrelay/api/investigations` and displayed “Workspace API unavailable.” No public MongoDB connection was available; the existing `.env` points at a local database. The public build now uses explicit `VITE_PUBLIC_DEMO=1` to render a browser-only walkthrough of the checked-in synthetic fixtures and the shared build-time diagnosis policy. It offers two cases, staged evidence, trace-driven diagnosis comparison, recovery telemetry and replay. It labels the data synthetic and links to the full local API setup. The local build keeps the editable API workspace.

Before deployment, the subpath production build, ESLint, and 20/20 browser tests passed. A separate subpath preview was visually checked at 390, 900 and 1440 px with no horizontal overflow or `/api/` calls. This is a public demonstration fix, not a hosted persistent backend. A writable public workspace remains blocked on a deployed API and persistent MongoDB connection.

The clean committed worktree was deployed as Vercel production `dpl_892juR9aGnNQxcFWxfh8oADGLEcC` with `VITE_PUBLIC_DEMO=1`. Browser checks on both `fixrelay-public.vercel.app/fixrelay/` and `ninadnaik.dev/fixrelay/` showed the public walkthrough with zero API requests and zero page errors. On the live portfolio URL, 390 and 1440 px runs switched cases, added the independent trace, opened recovery, advanced replay, and had no horizontal overflow. The four unrelated pre-existing untracked note files were not included in the deployment.
