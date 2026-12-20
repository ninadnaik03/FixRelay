# FixRelay

FixRelay traces software incidents from the first observation through diagnosis, code investigation, and measured recovery. It preserves evidence provenance and explains competing hypotheses, including when the available evidence does not support a diagnosis.

During an incident, metrics, logs, deployment records and hypothesis notes often live in separate tools. FixRelay ties them to one service and environment so the next responder can check what supports the diagnosis, what is still missing, and which measurements justify recovery.

The public homepage includes an autonomous synthetic demo and the v4 benchmark. The deployed public workspace is a browser-only walkthrough of two synthetic incidents: visitors can inspect evidence, compare diagnoses before and after an independent trace, examine recovery telemetry, and replay observations. It does not save investigations. The full local workspace adds investigation search, evidence validation, GitHub commit verification, recovery, replay, and evidence-linked Code0 handoffs through Express and MongoDB.

![FixRelay homepage with the interactive synthetic checkout demonstration](docs/product-experience/home.png)

![FixRelay workspace showing recorded latency, diagnosis and recovered checkout telemetry](docs/product-experience/workspace.png)

## Architecture

React and Vite render the public pages and operational workspace. Express validates and handles workspace requests, MongoDB persists investigations, and the reasoning engine derives rankings, graph relationships, recovery assessments and handoffs. The browser-only demo uses synthetic fixtures and build-time scores. The benchmark view loads a compact summary derived from frozen v4 results.

The static public deployment sets `VITE_PUBLIC_DEMO=1` at build time to render the browser walkthrough at `#/workspace`. Local development leaves that variable unset and uses the real API workspace. A writable public workspace requires a separately deployed API and persistent MongoDB connection; the Vercel static project does not provide either.

```mermaid
flowchart LR
  Workspace[React workspace] -->|/api| API[Express and Zod]
  API --> Mongo[(MongoDB investigations)]
  API --> Rules[Graph, diagnosis, recovery, replay and handoff]
  API -->|optional commit check| GitHub[Public GitHub API]
  Generators[Synthetic observations and separate labels] --> Evaluator[Offline predictions and scoring]
  Evaluator --> Projection[Validated benchmark summary]
  Projection --> Public[Public pages]
  Fixtures[Local demonstration fixtures] --> Public
```

### Developer map

The browser starts in `client/src/main.jsx`; `Navigation.jsx` resolves hash routes, while `HomePage.jsx`, `Workspace.jsx`, and `Documentation.jsx` own the three main views. `client/src/workspace-api.js` handles workspace HTTP responses. The API starts in `server/src/index.js`, mounts `server/src/routes/investigations.js` through `app.js`, validates requests with `schemas.js`, and persists `models/Investigation.js` documents through Mongoose. `server/src/domain/` contains reasoning, graph, replay, recovery, and handoff rules; `services/github.js` handles the external commit check. `server/test/` and `browser/` hold API/domain and browser checks. See [architecture](docs/architecture.md), [API](docs/api.md), and the [benchmark map](benchmark/README.md) before changing these areas.

The routes coordinate validation, persistence, and domain functions. Benchmark generators and historical comparators live under `benchmark/`; they are not a second application entry point. The public demo uses synthetic fixtures and does not write investigations.

## Start locally

Requirements: Node 24, npm 11 and MongoDB Community Server listening at `127.0.0.1:27017` (or a MongoDB Atlas connection). The initial development environment used Node `v24.20.0` and npm `11.19.0`. Copy `.env.example` to `.env` and set `MONGODB_URI` for development and `MONGODB_TEST_URI` for an **isolated test database**. Tests delete their own records from the test database. Never point `MONGODB_TEST_URI` at the development database.

On PowerShell, use `npm.cmd`:

```powershell
npm.cmd ci
npm.cmd run dev
```

Open `http://localhost:5173`. The Vite client proxies `/api` to Express on port 3001. Start both with the root `dev` script. The API health check is `http://localhost:3001/api/health`.

Use `npm.cmd run dev --workspace client` to preview the homepage, demo, benchmarks and docs independently of the API. `/#/workspace` opens the investigation list, `/#/workspace/<id>` opens a specific investigation, and `/#/docs` opens documentation. Existing `/#<id>` investigation links still work.

To add the three labelled sample incidents to the development database, run `npm.cmd run seed --workspace server`. Running it again updates those scenarios without duplicates.

## Verify

```powershell
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run test:browser
node benchmark/v4/integrity.js verify
```

Browser tests use installed Chrome on this Windows workspace; CI downloads Playwright Chromium. Database-backed tests require `MONGODB_TEST_URI` and exercise a real MongoDB server. Use a dedicated database name ending in `fixrelay_test`; each suite adds a unique suffix and rejects names that would exceed MongoDB's limit. The startup test launches the real server with a temporary env file pointing to its own scratch database, without connecting to `MONGODB_URI`. See the [verification record](docs/product-experience/verification.md) for the product checks and limitations.

## Demonstrate

1. Seed scenarios and inspect the synthetic recovery pass, conflicting metrics with a failed recovery, and missing after evidence with an inconclusive result.
2. Create an investigation, add a metric with source and provenance, refresh, then confirm the record and stable evidence ID remain.
3. Add a second comparable metric with a different value and inspect the conflict panel.
4. Add a hypothesis and check that it appears separately from observed facts in the CodeZero handoff prompt. Copy or export the prompt.
5. Add a public GitHub commit using a full 40-character SHA. Inspect its verified, not-found, rate-limited or network status and checked time. An invalid SHA receives a validation error.
6. Enter before/after recovery measurements. Check pass, fail, and missing-after inconclusive classifications with exact reasons.

The Evidence tab shows degradation, deployment timing, directed service dependencies and ranked hypotheses with signed evidence contributions. It flags suspected missing causes and suggests which measurements to collect manually. The Code changes tab shows GitHub verified commit files and an engineering handoff. The Recovery tab reports stability across cited baseline, degraded and post-fix observations. Replay reconstructs earlier decisions and allows a temporary evidence exclusion. The Documentation view summarizes the synthetic v4 research challenge alongside earlier results. See the [100,000-incident v4 report](docs/incident-intelligence-v4/report.md), [v3 report](docs/open-set/report.md), [v2 evaluation](docs/overnight/report.md), [v1 evaluation](docs/evaluation.md), [algorithms](docs/algorithms.md), [API contract](docs/api.md), and [CodeZero usage](docs/code0-usage.md).

## Benchmark results

V4 evaluated 100,000 synthetic incidents across 5,000 scenario family configurations. On the 20,000-incident distribution-shift challenge, FixRelay achieved 76.83% Top-1 among listed causes and 88.21% selective accuracy at 65.25% coverage. The public matrix includes exact denominators, missed targets, and separate stress-test populations. The synthetic results do not establish production accuracy. [Protocol and full results](docs/incident-intelligence-v4/report.md).

## Code0 development experience

Ninad Nagaraj Naik used the Code0 VS Code extension for the initial approved MVP work item. The record distinguishes independent developer checks from agent-run tests.

| Development activity | How Code0 helped | Independent verification | Outcome |
| --- | --- | --- | --- |
| Plan the first deliverable | Split the approved MVP work item into foundation, persistence, evidence, frontend, browser scenarios, and delivery. | Ninad approved the plan. There is no separate personal test recorded for this step. | An ordered MVP implementation and verification scope. |
| Persist investigations in MongoDB | Implemented the backend persistence task with an investigation document, routes, and validation. | Ninad installed MongoDB Community Server and verified connectivity in Compass. The agent separately ran automated persistence checks. | Saved investigations and stable evidence IDs that survive reload. |
| Connect evidence to an engineering handoff | Implemented evidence analysis and frontend tasks, including observation entry, conflicts and the copyable prompt. | Ninad independently built the frontend. Feature-level behaviour is recorded in the agent's browser and domain tests. | A responder can review cited evidence and copy a structured handoff. |
| Verify the first browser workflow | Implemented synthetic scenarios and the browser regression task, exposing an asynchronous form-reset issue and a persistence race. | Ninad ran the production build in his local terminal. Lint, API, and browser results were recorded separately as automated checks. | A reproducible create, reload, evidence, prompt, and recovery journey. |

Code0 reported that its 400 daily tool calls were consumed. Subsequent engineering continued in standalone OpenAI Codex, including advanced reasoning, later benchmark work, frontend refinement, and this documentation. The exported Code0 handoff is a separate product capability and is transferred manually. [Code0 Usage page in the running app](http://localhost:5173/#/code0-usage) · [Development record](docs/code0-usage.md) · [Frontend verification](docs/product-experience/verification.md).

Manual acceptance defects FR-001 and FR-002, their root causes and verification, are recorded in [startup defects](docs/startup-defects.md).

## Limits and deployment preparation

For a future static build under `/fixrelay/`, set `FIXRELAY_BASE_PATH=/fixrelay/` when running `npm.cmd run build`, and configure the host to serve that build at `/fixrelay/`. The hash routes then stay within that path. The public homepage, demo, benchmarks, and docs need no backend. With a subpath build, workspace requests stay under `/fixrelay/api/` and show an unavailable-API message if there is no backend; the static site must not proxy those requests to an unrelated root `/api`. No public backend is configured by this repository.

The operational application has no authentication or tenant separation, so run its API only in a trusted assessment environment. Set `MONGODB_URI`, `PORT`, a MongoDB network policy and HTTPS at the ingress. The GitHub integration uses the public API and can be rate limited. Recovery is a deterministic threshold check, not a statistical causal proof. Synthetic scenario data is explicitly labelled and must not be mistaken for production telemetry. There is no live Vörr integration or automated code change.
