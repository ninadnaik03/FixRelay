# API contract

All JSON endpoints live under `/api`. Errors use `{ "error": { "code": "...", "message": "..." } }`; invalid bodies return 400, missing investigations 404, and unexpected failures 500.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Service health |
| GET | `/investigations` | List, optionally filtered by `service`, `environment`, `status` |
| POST | `/investigations` | Create with title, service, environment, optional summary/status/synthetic |
| GET | `/investigations/:id` | Load one stored investigation |
| PATCH | `/investigations/:id` | Edit investigation metadata |
| POST | `/investigations/:id/evidence` | Add a stable-ID typed observation |
| POST | `/investigations/:id/hypotheses` | Add a labelled unverified hypothesis |
| POST | `/investigations/:id/deployments` | Check a full GitHub SHA and save result |
| POST | `/investigations/:id/recovery` | Classify and save a recovery measurement |
| GET | `/investigations/:id/analysis` | Coverage, conflicts, verified code references and aggregate recovery |
| GET | `/investigations/:id/intelligence` | Deterministic correlation findings and explained hypothesis ranking |
| GET | `/investigations/:id/counterfactuals` | Bounded leave-one-observation-out changes in recommendation |
| GET | `/investigations/:id/replay?at=<ISO>&exclude=<id>` | Reconstructed evidence, ranking and recovery at available time |
| GET | `/investigations/:id/graph` | Derived, typed evidence graph |
| GET | `/investigations/:id/handoff` | Evidence-linked CodeZero prompt |
| GET | `/investigations/:id/export?format=markdown` | Markdown export; JSON by default |

Evidence requires `source`, `service`, `environment`, ISO `observedAt`, `provenance`, `type` (`metric`, `log`, `trace`, `deploy`, `note`) and object `payload`. Metric conflict detection compares finite values at the same timestamp, service, environment, name, unit and window. A trace may supply `payload.peerService` for an observed directed dependency.

Structured event producers can supply `eventTime`, `ingestedAt`, `clockOffsetMs`, `clockUncertaintyMs` and a stable `observationKey`. Offset is reported clock time minus true time. Replay considers both ingestion and saved addition time. With no `at` it uses the latest observations. Omitting `exclude` includes all evidence available at the selected instant. Exclusions never write to MongoDB.

An instrument that reports a local diagnostic can set `payload.mode` to `local`, `payload.incidentSignal` to `deployment`, `configuration`, `infrastructure`, `external` or `capacity`, and `payload.status` to `error`. Use `payload.polarity: "normal"` for a comparable normal measurement. Set `payload.independenceKey` to the originating instrument or pipeline when it is known. Multiple forwarded records from one origin should reuse that key. `payload.trust` may be `primary` or `relay`. These are declared evidence properties, and the application does not authenticate their quality.

Intelligence and replay results add diagnosis status and, on abstention, up to three manual evidence recommendations. The ranking may cite `unknown.evidenceIds` for local signals not represented by any candidate. Scores remain heuristic evidence points. The CodeZero handoff and Markdown export include the same reasons and supported citations.

The evidence, hypothesis, deployment and recovery append endpoints accept an optional `Idempotency-Key` header containing up to 128 alphanumeric characters, dots, hyphens or underscores. The first append returns 201. Identical retries return 200 with `Idempotency-Replayed: true`. Reusing a key with different data in the same investigation and append endpoint returns 409.

Recovery requires `service`, `environment`, `metric`, `unit`, `threshold`, `direction` (`below` or `above`) and `beforeWindow`. For statistical recovery, supply `baselineWindow`, `afterWindow`, and `evidenceIds` citing at least five matching metric observations at distinct times per window. The assessment uses cited samples and can return `pass`, `partial`, `fail` or `inconclusive`. Uncited `samples` arrays cannot verify recovery. Unknown IDs are rejected. Legacy requests using numeric `before` and optional `after` retain the threshold assessment. `analysis.recovery.verified` is true only when all required metrics show stable recovery in three cited windows.

For clock-aligned verification, also supply ISO `incidentTime` and `fixTime`, and `windowBounds` mapping each named window to its ISO start and end. Optional `toleranceMs` expands window bounds up to 300,000 ms. A post-fix observation must still be strictly later than the fix across its full reported clock uncertainty interval.

The API uses adaptive sparse clock-aligned verification for these dated assessments. Its default and maximum tolerance is 300,000 ms. A verified pass requires at least three distinct baseline, three degraded, and four post-fix times with sustained early and late coverage. The adaptive path can document some failures and relapses with fewer observations. The legacy and historical benchmark entry points use their versioned rules.

Hypotheses accept optional `category`, `service`, `environment`, `supportingEvidenceIds` and `contradictingEvidenceIds`. Evidence IDs must already exist. A recommendation needs scoped diagnostic support. Metric payloads may include a numeric `baseline` for degradation findings.

`intelligence.findings` has stable IDs, type, evidence IDs and a reason. `intelligence.hypotheses` returns ordered candidates with signed heuristic contributions, candidate margin, and an `abstain` result. The contribution fields vary by reasoner. `graph.nodes` and `graph.edges` include typed relationships and their observation IDs. The handoff returns `prompt` and `evidenceReferences`. GitHub verification uses a five-second timeout and a 2 MiB response limit. It stores at most 30 changed files and 2,000 patch characters per file, plus availability and truncation flags. Only a matching SHA from GitHub is verified.
