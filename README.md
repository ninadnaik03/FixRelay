# FixRelay

FixRelay traces software incidents from the first observation through diagnosis, code investigation, and measured recovery. It preserves evidence provenance and explains competing hypotheses, including when the available evidence does not support a diagnosis.

During an incident, metrics, logs, deployment records and hypothesis notes often live in separate tools. FixRelay ties them to one service and environment so the next responder can check what supports the diagnosis, what is still missing, and which measurements justify recovery.

The homepage includes an autonomous synthetic demo, a click-to-play video and an offline investigation walkthrough at `/#/workspace-demo`. The workspace supports investigation search, evidence validation, GitHub commit verification, recovery, replay and evidence-linked Code0 handoffs. The V5 benchmark explorer compares three synthetic evaluation splits and can rank services from telemetry JSON entirely in the browser.

![FixRelay homepage with the interactive synthetic checkout demonstration](docs/product-experience/home.png)

![FixRelay workspace showing recorded latency, diagnosis and recovered checkout telemetry](docs/product-experience/workspace.png)

## Architecture

React and Vite render the public pages and operational workspace. Express validates and handles workspace requests, MongoDB persists investigations, and the reasoning engine derives rankings, graph relationships, recovery assessments and handoffs. The browser-only demo uses synthetic fixtures and build-time scores. The benchmark views load compact aggregate results. V5 ranks services from raw before-and-after windows using robust signal deviations, onset timing and dependency evidence. The operational workspace uses its existing investigation evidence model.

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

## Start locally

Requirements: Node 24, npm 11 and MongoDB Community Server listening at `127.0.0.1:27017` (or a MongoDB Atlas connection). The initial development environment used Node `v24.20.0` and npm `11.19.0`. Copy `.env.example` to `.env` and set `MONGODB_URI` for development and `MONGODB_TEST_URI` for an **isolated test database**. Tests delete their own records from the test database. Never point `MONGODB_TEST_URI` at the development database.

On PowerShell, use `npm.cmd`:

```powershell
npm.cmd ci
npm.cmd run dev
```

Open `http://localhost:5173`. The Vite client proxies `/api` to Express on port 3001. Start both with the root `dev` script. The API health check is `http://localhost:3001/api/health`.

Use `npm.cmd run dev --workspace client` to preview the homepage, demo, benchmarks and docs independently of the API. `/#/workspace` opens the investigation list, `/#/workspace/<id>` opens a specific investigation, and `/#/docs` opens documentation. Existing `/#<id>` investigation links still work. Open `/#/benchmark-v5` for the V5 results and telemetry explorer.

To add the three labelled sample incidents to the development database, run `npm.cmd run seed --workspace server`. Running it again updates those scenarios without duplicates.

## Verify

```powershell
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run test:browser
```

Browser tests use installed Chrome on Windows and Playwright Chromium in CI. Persistence, public workspace and startup tests use isolated MongoDB test databases derived from `MONGODB_TEST_URI`. Use a dedicated local test URI with a database name ending in `fixrelay_test`.

## Demonstrate

1. Seed scenarios and inspect the synthetic recovery pass, conflicting metrics with a failed recovery, and missing after evidence with an inconclusive result.
2. Create an investigation, add a metric with source and provenance, refresh, then confirm the record and stable evidence ID remain.
3. Add a second comparable metric with a different value and inspect the conflict panel.
4. Add a hypothesis and check that it appears separately from observed facts in the CodeZero handoff prompt. Copy or export the prompt.
5. Add a public GitHub commit using a full 40-character SHA. Inspect its verified, not-found, rate-limited or network status and checked time. An invalid SHA receives a validation error.
6. Enter before/after recovery measurements. Check pass, fail, and missing-after inconclusive classifications with exact reasons.

The Evidence tab shows degradation, deployment timing, directed service dependencies and ranked hypotheses with signed evidence contributions. It flags suspected missing causes and suggests which measurements to collect manually. The Code changes tab shows GitHub verified commit files and an engineering handoff. The Recovery tab reports stability across cited baseline, degraded and post-fix observations. Replay reconstructs earlier decisions and allows a temporary evidence exclusion. The Documentation view summarizes the synthetic v4 research challenge alongside earlier results. See the [100,000-incident v4 report](docs/incident-intelligence-v4/report.md), [v3 report](docs/open-set/report.md), [v2 evaluation](docs/overnight/report.md), [v1 evaluation](docs/evaluation.md), [algorithms](docs/algorithms.md), [API contract](docs/api.md), and [CodeZero usage](docs/code0-usage.md).

## Benchmark results

V5 generated **500,000 synthetic incidents** across **25,000 scenario families**. Development, validation and calibration account for 225,000 cases. The remaining 275,000 cases make up the evaluations below. The input digest audit found zero exact duplicates.

| Evaluation split | Cases | Top-1 among listed causes | Top-3 among listed causes | Coverage | Selective accuracy |
| --- | ---: | ---: | ---: | ---: | ---: |
| Held-out final | 100,000 | 81.75% | 93.25% | 16.70% | 94.71% |
| Distribution shift | 125,000 | 61.52% | 83.91% | 6.12% | 86.39% |
| Adversarial | 50,000 | 57.62% | 81.68% | 6.08% | 83.39% |

Coverage uses all incidents in a split. Selective accuracy uses only accepted diagnoses. The shift run accepted 7,650 diagnoses, with 6,609 correct. V4 used a different synthetic population and its scores are reported separately. Production performance remains unmeasured by these synthetic runs.

[Reproduce V5](benchmark/README.md#v5-synthetic-telemetry-benchmark) · [V5 aggregate results](client/src/v5-results.json) · [V4 results](docs/incident-intelligence-v4/report.md)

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

The default Express app is for a trusted local workspace. The optional serverless public mode uses isolated anonymous sessions with bounded storage and seven-day retention. It is intended for assessment and has no accounts, team sharing or account recovery. Keep incident data and credentials out of public demo sessions. The GitHub integration uses the public API and can be rate limited. Recovery uses recorded threshold checks. Code0 handoffs are exported manually.

[Public workspace configuration](docs/public-workspace.md)
