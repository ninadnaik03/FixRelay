# FixRelay

FixRelay is a MERN incident-to-code handoff workspace. It keeps operational observations, provenance, unverified hypotheses, code references and recovery measurements together. Its included scenarios are synthetic; the app has no live Vörr connection.

## Start locally

Requirements: Node 24, npm 11 and MongoDB Community Server listening at `127.0.0.1:27017` (or a MongoDB Atlas connection). The initial development environment used Node `v24.20.0` and npm `11.19.0`. Copy `.env.example` to `.env` and set `MONGODB_URI` for development and `MONGODB_TEST_URI` for an **isolated test database**. Tests delete their own records from the test database. Never point `MONGODB_TEST_URI` at the development database.

On PowerShell, use `npm.cmd`:

```powershell
npm.cmd ci
npm.cmd run dev
```

Open `http://localhost:5173`. The Vite client proxies `/api` to Express on port 3001. Start both with the root `dev` script. The API health check is `http://localhost:3001/api/health`.

To add the three labelled sample incidents to the development database, run `npm.cmd run seed --workspace server`. Running it again updates those scenarios without duplicates.

## Verify

```powershell
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run test:browser
```

Browser tests use installed Chrome on this Windows workspace; CI downloads Playwright Chromium. Both unit/API and browser tests connect to `MONGODB_TEST_URI`. The persistence tests exercise a real MongoDB server, rather than an in-memory substitute.

## Demonstrate

1. Seed scenarios and inspect the synthetic recovery pass, conflicting metrics with a failed recovery, and missing after evidence with an inconclusive result.
2. Create an investigation, add a metric with source and provenance, refresh, then confirm the record and stable evidence ID remain.
3. Add a second comparable metric with a different value and inspect the conflict panel.
4. Add a hypothesis and check that it appears separately from observed facts in the CodeZero handoff prompt. Copy or export the prompt.
5. Add a public GitHub commit using a full 40-character SHA. Inspect its verified, not-found, rate-limited or network status and checked time. An invalid SHA receives a validation error.
6. Enter before/after recovery measurements. Check pass, fail, and missing-after inconclusive classifications with exact reasons.

The Evidence tab shows degradation, deployment timing, directed service dependencies and ranked hypotheses with signed evidence contributions. It flags suspected missing causes and suggests which measurements to collect manually. The Code changes tab shows GitHub verified commit files and an engineering handoff. The Recovery tab reports stability across cited baseline, degraded and post-fix observations. Replay reconstructs earlier decisions and allows a temporary evidence exclusion. The Documentation view summarizes the synthetic v4 research challenge alongside earlier results. See the [100,000-incident v4 report](docs/incident-intelligence-v4/report.md), [v3 report](docs/open-set/report.md), [v2 evaluation](docs/overnight/report.md), [v1 evaluation](docs/evaluation.md), [algorithms](docs/algorithms.md), [API contract](docs/api.md), and [CodeZero usage](docs/code0-usage.md).

Manual acceptance defects FR-001 and FR-002, their root causes and verification, are recorded in [startup defects](docs/startup-defects.md).

## Limits and deployment preparation

The application has no authentication or tenant separation, so deploy only to a trusted assessment environment. Set `MONGODB_URI`, `PORT`, a MongoDB network policy and HTTPS at the ingress. The GitHub integration uses the public API and can be rate limited. Recovery is a deterministic threshold check, not a statistical causal proof. Synthetic scenario data is explicitly labelled and must not be mistaken for production telemetry. There is no live Vörr integration or automated code change.
