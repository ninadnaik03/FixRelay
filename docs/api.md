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
| GET | `/investigations/:id/graph` | Derived, typed evidence graph |
| GET | `/investigations/:id/handoff` | Evidence-linked CodeZero prompt |
| GET | `/investigations/:id/export?format=markdown` | Markdown export; JSON by default |

Evidence requires `source`, `service`, `environment`, ISO `observedAt`, `provenance`, `type` (`metric`, `log`, `trace`, `deploy`, `note`) and object `payload`. For metric conflict detection, payload should contain `name`, `unit`, `window` and `value`. Two metric observations conflict only when service, environment, name, unit and window match while values differ.

Recovery requires service, environment, metric, unit, numeric before and threshold, direction (`below` or `above`) and before window. After and after window may be omitted; the result is then `inconclusive`. A service/environment mismatch or identical windows is also inconclusive. Threshold comparisons yield `pass` or `fail` with a reason.

Hypotheses accept optional `category`, `service`, `environment`, `supportingEvidenceIds` and `contradictingEvidenceIds`. Evidence IDs must already exist in the investigation. Free-text hypotheses remain valid but cannot become a recommended cause without explicit support. Metric payloads may include a numeric `baseline` for degradation findings. Recovery accepts optional `evidenceIds`; unknown IDs are rejected. The saved individual threshold result retains its legacy behavior, while `analysis.recovery` aggregates only cited, comparable before and after observations and returns `inconclusive` for missing or contradictory evidence.

`intelligence.findings` has stable IDs, type, evidence IDs and a reason. Temporal deployment relationships are inferred clues. `intelligence.hypotheses` returns ordered candidates with integer contributions and an `abstain` result. `graph.nodes` and `graph.edges` are derived from stored records, with typed relationships and source evidence IDs. GitHub verification stores at most 30 changed files and 2,000 patch characters per file, plus availability and truncation flags. Only a matching SHA from GitHub is verified.
