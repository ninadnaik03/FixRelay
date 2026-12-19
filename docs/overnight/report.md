# FixRelay overnight engineering report

Benchmark v2 stress-tests ranking and recovery on 5,000 primary and 1,000 separately generated challenge incidents. On the 3,000-case primary final split, revised FixRelay reached 82.44% Top-1 and 96.06% selective accuracy at 68.50% coverage. On the challenge it reached 77.67% Top-1 and 75.37% selective accuracy at 88.10% coverage. The evaluator compared identical observations and candidates with a frozen copy of the previous engine and four baselines. Challenge results were opened after selecting the revised engine and acceptance margin.

## Integrity and validity

The initial HEAD and working tree are recorded separately. All 31 historical v1 digests are preserved. The preservation check accepts LF and CRLF versions of the same UTF-8 text and checks non-text files byte for byte. Comparing the archived digests to the Git blobs at `0502081` found 30 exact matches. Converting the LF blob for `benchmark/v1/checkpoint-ranking.js` to CRLF produced the remaining original digest exactly. The v1 fixture and v2 source manifests already use normalized LF text, and v2 generates its input and label JSONL streams with explicit LF. Their digests are unchanged.

The v1 independent audit reproduced 155/155, but a structural count of scope-matched log and trace links alone scored 128/155. Removing analyst links led to zero recommendations. This is strong evidence that v1's annotation structure explained much of its clean result. [Initial inventory](initial-inventory.txt) · [v1 audit](v1-audit.md)

| Dataset | Development | Validation | Final | Unique families |
| --- | ---: | ---: | ---: | ---: |
| Primary | 1,000 | 1,000 | 3,000 | 100 |
| Challenge | — | — | 1,000 | 50 |

Candidate count ranges from 5 through 20. The primary category totals are 700 deployment, 600 configuration, 600 infrastructure, 600 external dependency, 600 cascading, 500 contradictory, 500 insufficient, 400 misleading timing and 500 partial or unstable recovery. All 6,000 content fingerprints are unique within their splits, the case IDs cannot repeat across splits, and no family crosses a split. Generators, manifest, protocol and input and label digests are versioned. The tests poison nested metadata and observe that ranking and recovery finish before the runner reads outcomes. [Manifest](../../benchmark/overnight/manifest.json) · [Protocol and denominator definitions](../../benchmark/overnight/protocol.md)

Structural similarity remains high. Of 182 distinct evidence-type prefixes in final, 146 occur in development or validation. In a fixed two-case-per-family sample, all 120 final examples had a development or validation neighbor with feature trigram Jaccard at least 0.90. In challenge, 0 of 100 did, with a median nearest similarity of 0.833 and no overlapping sampled prefixes. The measurement detects shared evidence grammar rather than semantic duplicate incidents. Primary and challenge both use simple language signatures and controlled effects. The challenge uses independently written topology and sampling code, but its generated partial annotations still use some simulated cause-linked observations. Competing failures are scored against a single primary label, so this evaluation does not measure multi-cause recall. [Similarity audit](../../benchmark/overnight/results/similarity.json)

## Comparative results and uncertainty

| Measure | Primary final | Challenge |
| --- | ---: | ---: |
| Revised Top-1 | 82.44% (2,179/2,643) | 77.67% (699/900) |
| Previous FixRelay Top-1 | 65.87% | 44.44% |
| Gain over previous | +16.57 pp | +33.22 pp |
| Strongest baseline | Evidence weighted, 53.46% | Evidence weighted, 46.11% |
| Paired gain over strongest baseline | +28.98 pp | +31.56 pp |
| 95% family bootstrap interval, gain | +26.76 to +31.64 pp | +28.56 to +34.33 pp |
| 95% interval, revised Top-1 | 79.78% to 84.95% | 76.44% to 79.00% |
| 95% interval, selective accuracy | 94.80% to 97.25% | 74.41% to 76.57% |
| Clean recovery macro-F1 | 0.995 | 0.993 |
| False recovery verification | 0/1,650 | 0/600 |
| Ineligible-case abstention recall | 700/762 | 29/182 |
| Attribution precision | 3,569/4,016 | 1,328/1,546 |
| Attribution recall | 3,569/6,076 | 1,328/2,152 |
| Handoff citation validity | 518,841/518,841 | 125,602/125,602 |
| Handoff citation completeness | 6,076/6,076 | 2,152/2,152 |
| Risk-coverage area | 0.0638 | 0.0967 |

Completeness includes the handoff's observed facts, so it cannot establish that the rationale surfaced every diagnostic event. The bootstraps have 500 draws clustered by family within synthetic category. Zero observed false verifications produce a degenerate percentile interval, which cannot bound the risk on operational data. Final and challenge each use 28 experimental configurations. That is 84,000 and 28,000 repeated evaluations of 3,000 and 1,000 incidents, respectively. No confidence calibration was fitted.

The full target matrix reports four misses. Challenge Top-1 was **77.67%** against 80%, Top-3 **87.89%** against 92%, selective accuracy **75.37%** against 95%, and recovery F1 with 25% random missingness **0.675** against 0.80. Challenge coverage, moderate jitter recovery, false verification, duplicate invariance at both intensities, evidence order invariance and paired Top-1 gain met their point targets. [Target and experiment tables](../../benchmark/overnight/results/tables.md) · [Final JSON](../../benchmark/overnight/results/final/results.json) · [Challenge JSON](../../benchmark/overnight/results/challenge/results.json)

## Ablation, robustness and failure analysis

Contradiction handling had the largest challenge ranking effect. Removing it reduced Top-1 by 3.56 pp, lowered selective accuracy from 75.37% to 69.89%, and raised coverage to 95.00%. Removing abstention increased coverage to 100% and reduced accuracy to 69.90%. Removing temporal scoring left challenge Top-1 flat and reduced coverage by 4.8 pp. Disabling graph or propagation slightly increased challenge Top-1 by 0.22 pp. Their preset weights did not help clean ranking in this shifted benchmark. Source reliability removal was null because the generated records supplied source and provenance. Deduplication mattered on primary, where removing it reduced Top-1 by 1.51 pp. It changed only three decisions on the clean challenge.

At ±120 seconds of timestamp jitter, recovery F1 remained 0.995 on primary final and 0.993 on challenge. At ±420 seconds it fell to 0.444 and 0.701. Under 10%, 25%, and 50% missingness, challenge recovery F1 was 0.924, 0.675, and 0.143. Timing uncertainty and clearly separated windows prevent unsupported passes. Sparse data and larger jitter now primarily cause inconclusive decisions. Combining missingness, jitter and candidate noise reduced Top-1 to 67.08% on primary and 69.56% on challenge. Coverage was 49.73% and 62.90% respectively. No tested perturbation resulted in a false verified pass in either split.

An exploratory recovery comparison reproduced the historical v1 jitter F1 of 0.380. The frozen classifier attributed 272 of 360 metric outcomes to same-time conflicts. The v1 perturbation frequently collided observations on a minute grid. On identical v2 challenge inputs at ±120 seconds, recovery F1 improved from 0.979 to 0.993. At ±420 seconds it regressed from 0.906 to 0.701, and with 25% missingness it regressed from 0.717 to 0.675. Both versions observed zero false passes in those runs. The revised guards trade classification availability for phase and coverage guarantees. [Paired recovery review](../../benchmark/overnight/results/recovery-review.json)

Challenge C3 accepted a plausible distractor even though the simulator placed the cause outside the candidate pool. The engine abstained on only 6 of 100 omitted causes, a major reliability gap. In C6 a strong misleading alert outranked one weak true-cause observation. C57 had a latent pass but was reported partial because a post-fix sample exceeded the conservative stability bound. Primary P2-1 is a correct diagnosis with failed recovery, illustrating that the two judgments are separate. [Ablation figure](../../benchmark/overnight/results/figures/challenge-ablation.svg) · [Missingness](../../benchmark/overnight/results/figures/missingness.svg) · [Timestamp jitter](../../benchmark/overnight/results/figures/timestamp-jitter.svg) · [Risk-coverage](../../benchmark/overnight/results/figures/risk-coverage.svg) · [Confusion matrix](../../benchmark/overnight/results/figures/recovery-confusion.svg)

## Engineering changes

- The evidence-first ranker handles explicit modality and scope terms, documented evidence quality, observations grouped by source, conflicting indications, clock-bounded temporal precedence, and directed trace paths. It emits signed explanations and supports bounded leave-one-out counterfactuals through the read-only API. A candidate can still win with one strong source and a large enough margin, which helps explain false acceptance under shift.
- Clock-aligned recovery distinguishes event time from ingestion time. Corrected event bounds must lie on the safe side of incident and fix boundaries. Configurable tolerance expands declared windows within those boundaries. The classifier uses observation identity and timestamp deduplication, median and MAD, at least five distinct readings per phase, and a sustained post-fix interval with late evidence. Uncertain or overlapping windows cannot verify recovery. The older assessment path remains for records without phase bounds.
- Investigation writes use a single atomic append or metadata update. An optional idempotency key is scoped by investigation and collection. Identical retries return the saved result, conflicting reuse returns HTTP 409. No key is required for old clients. Parallel requests can still make duplicate GitHub lookups before one wins the write, but they cannot append the same keyed operation twice. The verifier caps response bytes at 2 MiB and retains timeout and status handling.
- Replay filters on available time and recomputes a snapshot. New records carry their addition times. Late-arriving evidence cannot appear at its earlier event time. Linked hypotheses, recovery and verification appear only when their records and required observations are available. Excluding an observation changes only the view. Legacy records without addition timestamps use a conservative final checkpoint for hypotheses, deployments and recovery. Metadata edits are not versioned, so the reconstruction uses current scope.

## Scaling and external feasibility

On Windows 10.0.26300 with Node 24.20.0, an Intel Core i3-1215U (eight logical CPUs) and 7.73 GiB RAM, the optimized 10,000-observation p95 results were 74.78 ms ranking, 89.92 ms graph, 10.83 ms recovery and 54.86 ms handoff. Heap delta p95 was about 48.8, 55.5, 7.2 and 71.4 MiB respectively. The post-call heap delta is an allocation proxy. It is not peak or retained heap. The benchmark performs three warm-ups and 9 or 25 timed iterations per cell. At nine iterations p95 and p99 both report the maximum.

For the same input sizes, replacing global pair scans with timestamp and metric buckets plus indexed prior deployment lookup reduced 10,000-observation graph p95 from 11.31 seconds to 89.92 ms and handoff p95 from 18.27 seconds to 54.86 ms. A baseline sweep overlapped another evaluation for part of the run, so treat the before/after latency as a measured magnitude on this machine rather than a precise speedup estimate. The equivalence test checks comparable mixed metrics and deploys. Dense same-timestamp collision groups can still emit quadratically many pairs.

The separate isolated MongoDB sweep measured 6.78 ms p95 for a lean read of 1,000 observations and 32.04 ms p95 through the HTTP intelligence endpoint. These measurements include the local test database connection, while the pure algorithm sweep excludes the database and HTTP. [Scaling CSV](../../benchmark/overnight/results/performance.csv) · [Baseline timing](../../benchmark/overnight/results/performance-before.csv) · [API timing](../../benchmark/overnight/results/api-performance.csv) · [Latency figure](../../benchmark/overnight/results/figures/latency-scaling.svg) · [Memory figure](../../benchmark/overnight/results/figures/memory-scaling.svg)

The RCAEval adapter executed on the published quick-start CSV and derived 456 observations and 13 service candidates. The engine abstained with a tie. That artifact does not support an accuracy estimate or an operational validation claim. [RCAEval feasibility](rcaeval.md)

## Reproduction and review

From the repository root, with the lockfile dependencies and a configured isolated `MONGODB_TEST_URI`:

```powershell
node benchmark/overnight/audit.js
node benchmark/overnight/data.js verify
npm.cmd run benchmark:v2 -- development test-results/v2-development
npm.cmd run benchmark:v2 -- validation test-results/v2-validation
npm.cmd run benchmark:v2 -- final
npm.cmd run benchmark:v2 -- challenge
node benchmark/overnight/similarity.js
node benchmark/overnight/recovery-review.js
node --expose-gc benchmark/overnight/scale.js benchmark/overnight/results/performance-before.json --before
node --expose-gc benchmark/overnight/scale.js
node benchmark/overnight/api-scale.js
node benchmark/overnight/report.js
git diff --check
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run test:browser
```

Final checks passed: 35 unit and API tests across ten files, production build, lint, and five Playwright tests. The browser suite covered empty and populated states, investigation creation, evidence entry, ranked explanations, recovery, replay with a temporary exclusion and reset, handoff export, and layout checks at 390, 768, 1440 and 1920 pixels. The MongoDB test and performance runs used isolated, randomly named databases and only removed records created by their own run.

For review, split the work into (1) benchmark preservation, audit, corpus and runner, (2) reasoning, recovery and paired experimental results, (3) persistence, GitHub guards and indexed findings with equivalence and scaling evidence, and (4) replay UI and browser tests. Keep both synthetic benchmarks and the historical results together with their own protocol and digests. Finish by applying a new unseen challenge set focused on omitted causes, independently sourced corroboration and near-boundary recovery. Preserve the results here as evidence of the gaps.
