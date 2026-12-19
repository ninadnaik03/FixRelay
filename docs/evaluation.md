# Advanced reasoning evaluation

FixRelay benchmark v1 contains 240 controlled synthetic cases in 48 mechanism families. The 60 development cases came from 12 families. The final run used 180 cases from 36 other families. Candidate sets and evidence inputs were identical for all rankers. A fixed JSONL input and separate label file exist per split. The digest manifest and protocol predate scoring. Changes to the reasoner after the checkpoint used the development cases. The external replay has no overlap with these generated records. [Frozen protocol](../benchmark/v1/protocol.md) · [Digest manifest](../benchmark/v1/manifest.json)

| Synthetic scenario category | Development | Held out | Total |
| --- | ---: | ---: | ---: |
| Deployment regression | 10 | 30 | 40 |
| Configuration failure | 10 | 20 | 30 |
| External dependency failure | 10 | 20 | 30 |
| Database and infrastructure failure | 10 | 20 | 30 |
| Conflicting evidence | 5 | 25 | 30 |
| Insufficient evidence | 5 | 25 | 30 |
| Misleading temporal correlation | 5 | 20 | 25 |
| Partial or failed recovery | 5 | 20 | 25 |

## Measured held-out results

FixRelay ranked 155 of 155 assessable causes first, accepted 154 of 180 cases and correctly abstained on all 25 insufficient cases. The remaining abstention ranked the labelled cause first but fell below the direct evidence threshold. Recovery correctly classified 64 passes, 40 failures, 44 partial recoveries and 32 inconclusive outcomes. No false recovery verifications occurred among 116 non-pass cases. All 12 point targets were met. The paired 95% family bootstrap interval for the 12.9 percentage point improvement over the strongest baseline is 9.0 to 17.4 points, which spans the 10-point target. Zero observed errors yield degenerate bootstrap intervals on this fixture set. [Target matrix and baseline tables](../benchmark/results/heldout/tables.md) · [Machine results](../benchmark/results/heldout/results.json)

| Method | Top-1 | Top-3 | MRR | Accuracy on answers | Coverage |
| --- | ---: | ---: | ---: | ---: | ---: |
| FixRelay | 100.0% | 100.0% | 1.000 | 100.0% | 85.6% |
| Accepted checkpoint | 36.1% | 92.9% | 0.629 | 31.6% | 86.1% |
| Temporal proximity | 6.5% | 99.4% | 0.514 | 5.6% | 100.0% |
| Keyword relevance | 12.3% | 83.2% | 0.446 | 10.6% | 100.0% |
| Evidence weighted | 87.1% | 100.0% | 0.935 | 75.0% | 100.0% |

The checkpoint achieved recovery macro-F1 0.075 on the same inputs. It interpreted distinct samples within the post-fix window as contradictions and returned inconclusive broadly. Its zero false verifications came with substantially lower discrimination between recovery classes. The baselines rank candidates only. Selective metrics treat their unanswered-evidence cases as incorrect answers because all three always predict. Top-3 can be high even when Top-1 is poor with five candidates and stable ID tie breaking. See the protocol for scoring and denominators. [Comparison CSV](../benchmark/results/heldout/comparison.csv) · [Per-case predictions](../benchmark/results/heldout/predictions.csv)

## Component ablations

| Removed | Top-1 change | Coverage change | Selective accuracy change | Top candidate changes |
| --- | ---: | ---: | ---: | ---: |
| Temporal scoring | 0.0 pp | 0.0 pp | 0.0 pp | 0 |
| Contradiction handling | 0.0 pp | +0.6 pp | 0.0 pp | 0 |
| Graph reasoning | 0.0 pp | 0.0 pp | 0.0 pp | 3 |
| Abstention | 0.0 pp | +14.4 pp | −13.9 pp | 0 |

Absent graph reasoning, three unlabelled cases changed speculative first choice. Neither graph nor timing improved aggregate Top-1 on this comparison. The contradiction ablation accepted one additional correct case. Disabling abstention introduced 25 incorrect answers on cases with insufficient evidence. The ablations alter only ranking and leave recovery intact. [Ablation figure](../benchmark/results/heldout/ablations.svg) · [Ablation CSV](../benchmark/results/heldout/ablation.csv)

## Robustness

| Perturbation | Top-1 | Coverage | Selective accuracy | Recovery macro-F1 | False verified | Recovery changes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Clean | 100.0% | 85.6% | 100.0% | 1.000 | 0/116 | 0 |
| Every fourth observation removed | 83.9% | 68.3% | 100.0% | 0.625 | 0/116 | 73 |
| Observations and links duplicated | 100.0% | 85.6% | 100.0% | 1.000 | 0/116 | 0 |
| Timestamps jittered within seven minutes | 100.0% | 85.6% | 100.0% | 0.380 | 0/116 | 112 |
| Nearby unrelated release added | 100.0% | 85.6% | 100.0% | 1.000 | 0/116 | 0 |
| Unverified unrelated file listing added | 100.0% | 85.6% | 100.0% | 1.000 | 0/116 | 0 |

Injected releases changed the speculative top candidate on four unlabelled cases, leaving abstention decisions unchanged. Timestamp jitter placed incompatible values at identical instants in some metric series. Missing evidence often dropped a window below the minimum sample count. In both cases the conservative guard cost recovery classification accuracy. The current output does not recover sample identity from jittered or coarse clocks. [Robustness figure](../benchmark/results/heldout/robustness.svg) · [Robustness CSV](../benchmark/results/heldout/robustness.csv)

## Cases with diagnostic value

- **S011** ranks the serializer incompatibility first. Removing every fourth observation drops it to second and induces abstention. Jittering timestamps preserves rank but changes partial recovery to inconclusive.
- **S017** ranks the upload chunk parser regression first but abstains because the contradictory link lowers direct support below threshold. The checkpoint ranks another hypothesis first. With observations removed, recovery changes from pass to inconclusive.
- The clean run had no accepted incorrect cases or false recoveries. The stress tests expose a conservative failure mode and show that clean coverage and macro-F1 do not carry over when observability degrades.

The separate public-postmortem replay uses manually transcribed observations and candidate sets. Cloudflare's responder account supplies component-level corroboration for the WAF rule change. FixRelay ranks it first. The GitHub timeline is narrated at a coarser level, and FixRelay abstains on the partition-triggered database failover. Both recovery results are inconclusive because the reports do not supply comparable sampled windows for this replay. The historical cause labels were assigned from the reports, and the analyst links introduce hindsight. These two cases are qualitative examples. [Cloudflare report](https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/) · [GitHub report](https://github.blog/news-insights/company-news/oct21-post-incident-analysis/) · [External replay data and results](../benchmark/external/results.json)

## Timing and reproduction

The recorded run used Windows build 10.0.26300, Node 24.20.0, an Intel Core i3-1215U with eight logical processors, and 7.73 GiB RAM. After five warm sweeps, the runner made 3,600 in-process ranking calls on investigations with 34 to 59 observations and five candidates each. p50 was 0.188 ms, p95 0.442 ms, p99 0.821 ms, and maximum 3.924 ms. This is single-process ranking latency. GitHub, MongoDB, HTTP, graph rendering, and concurrency are outside the workload. Timing will vary on reruns. [Latency distribution](../benchmark/results/heldout/latency.svg)

Run from the repository root with Node and the existing lockfile dependencies. The synthetic and public-postmortem replay commands use no network or database.

```powershell
npm.cmd ci
node benchmark/v1/generate.js
npm.cmd run benchmark -- dev
npm.cmd run benchmark -- heldout
node benchmark/app-summary.js
node benchmark/external/replay.js
git diff --check
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run test:browser
```

The runner defaults to development. Pass a second argument to write a replication elsewhere, for example `npm.cmd run benchmark -- heldout test-results/replication`. The versioned release artifacts are under `benchmark/results/heldout`. They include raw JSON, individual predictions, a target matrix, ablation and robustness CSVs, confusion tables, risk-coverage, latency samples and standalone SVG figures. The external replay writes `benchmark/external/results.json`. Unit and browser tests that use MongoDB require `MONGODB_TEST_URI` targeting an isolated test database. Browser screenshots default to `test-results/screenshots`.

[Risk-coverage curve](../benchmark/results/heldout/risk-coverage.svg) · [Root confusion matrix](../benchmark/results/heldout/root-confusion.svg) · [Recovery confusion matrix](../benchmark/results/heldout/recovery-confusion.svg)

## Scope of the evidence and next milestone

The synthetic generator uses common conventions across splits. Diagnostic observations generally have higher signal and more independent corroboration than distractors. Correct links are partly supplied by a simulated analyst rather than discovered from unstructured incident data. The recovery profiles generally separate healthy and degraded medians cleanly. This benchmark supports comparison under these controlled conditions. It does not estimate production error rates, ascertain causality, or calibrate confidence. The family bootstrap describes sampled families within the design, and its precision is bounded by the number of families.

Before making operational performance claims, collect a new, independently annotated replay set with time-censored evidence, independently prepared candidate lists, clock metadata, multiple plausible causes, and noisy or near-threshold recovery series. Measure inter-reviewer agreement, risk under missingness, and end-to-end latency including persistence. Use new data to assess any future threshold or clock-alignment changes.
