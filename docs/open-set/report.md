# FixRelay open-set research report

FixRelay now distinguishes a supported diagnosis from competing, contradictory, incomplete and suspected missing-cause cases. It can recommend a specific manual observation to collect, recompute decisions in replay, and assess sparse recovery using phase-safe observations. The underlying MERN persistence and PR #4 benchmark inputs and results are preserved.

On the frozen 10,000-incident challenge, the engine rejected **1,657 of 1,741 omitted causes (95.18%)**, compared with **22.40%** for PR #4 on the same data. It accepted **5,313 of 10,000** incidents and was correct on **4,689** of those. This meets the omitted-cause objective while falling short of the 95% accuracy and 75% coverage goals. Top-1 improved, while Top-3 and MRR did not reach the desired level. Final evaluation results did not change the thresholds.

## Benchmark and validity

The exact category counts are 6,000 deployment, 5,000 configuration, 5,000 infrastructure, 5,000 external dependency, 6,000 cascade, 4,000 contradictory, 4,000 insufficient, 4,000 misleading correlation, 4,000 unstable recovery, 5,000 missing cause and 2,000 simultaneous failures. The category denotes the primary stressor; secondary stressors overlap. The omitted-cause denominator therefore extends beyond the missing-cause category.

| Split | Families | Unique generated cases |
| --- | ---: | ---: |
| Development | 200 | 10,000 |
| Validation | 150 | 7,500 |
| Calibration | 150 | 7,500 |
| Primary final | 300 | 15,000 |
| Shifted challenge | 200 | 10,000 |

Each family fixes a role graph with edge delays and trigger semantics, intervention recipe, fault port and response law. Chains, fanout, quorum, batch, retry, and fallback structures deliver different propagation schedules. The independently implemented challenge uses buffered broker tiers, feedback edges, attenuated propagation and heavy-tailed irregular recovery sampling. Candidate menus are built before faults are drawn. Logs, anomalous telemetry, normal probes and annotations simulate different signal quality, with distractors and unrelated deployments. Concurrent faults have distinct loci, and ranking credit uses the first true listed cause. Full joint cause recovery was outside this scoring rule.

The manifest verifies 1,000 unique declared structural signatures, 50 variations per family, exact within-split uniqueness and no shared family IDs across folds. That is not evidence of 1,000 independent observed incidents. Nearest-neighbor Jaccard on typed directed graph edges and delay bins, role degree and intervention descriptors found **174/300 final families** at similarity ≥0.90 to an earlier split. The median was 0.909. For the challenge, **0/200** reached 0.90 and the median was 0.148. Type-and-mode prefixes overlapped for 89 of 511 primary and 24 of 388 challenge patterns. Similarity depends on the representation. In particular, graph recipe vocabulary makes primary and challenge distinguishable. The benchmark remains a controlled simulation.

Tests verify a metadata allowlist and ensure the estimator runs before the scorer reads outcomes. Diagnosis receives no recovery-window samples or fix configuration, and hidden measurements stay in the acquisition environment. On the 400-case challenge panel, candidate-order and evidence-order permutations preserved decisions, candidate ID randomization changed some speculative tie ranks but left selective accuracy intact, and removing annotations left Top-1 unchanged at 74.55%. Shuffling labels reduced Top-1 to 10.0%. A validation-fit position shortcut got 37/330 Top-1 and count-only missing-cause detection got AUROC 0.425. A simple scope-matched signal count got **237/330 (71.82%)** on challenge, close to the full engine on that panel. This documents how much the structured diagnostic signals account for. A separate injected-removal test rejected 313/330 previously closed-set challenge cases. [Protocol](../../benchmark/v3/protocol.md) · [Frozen manifest](../../benchmark/v3/manifest.json) · [Post-hoc validity controls](../../benchmark/v3/results/integrity-audit.json)

The benchmark evaluated 132,600 method/case combinations for final and 88,400 for challenge, including bounded ablations, repeated acquisition steps and robustness configurations. These counts are separate from unique incidents. No raw synthetic corpus is stored. Generation streams deterministic cases, with per-split hashes and offset/limit batch commands for resumption.

## Diagnosis, comparative results and targets

| Method | Final Top-1 | Challenge Top-1 | Challenge Top-3 |
| --- | ---: | ---: | ---: |
| Revised FixRelay | 83.34% | 69.15% | 79.97% |
| PR #4 FixRelay | 75.67% | 63.41% | 87.61% |
| Random ranking | 9.56% | 9.30% | 28.42% |
| Temporal proximity | 62.74% | 42.56% | 63.17% |
| Keyword relevance | 10.48% | 9.49% | 29.39% |
| Evidence weighted | 62.37% | 45.91% | 65.79% |

On challenge, gain over PR #4 was **+5.74 pp** (95% paired family bootstrap interval **+4.54 to +6.90 pp**). Gain over the strongest simple baseline, evidence weighting, was **+23.24 pp** (**+22.31 to +24.11 pp**). Primary final gain over PR #4 was **+7.67 pp** (**+6.74 to +8.45 pp**). The 250 bootstrap replicates sample families within category. Challenge Top-1 CI was **68.33–70.00%**, selective accuracy **87.42–89.06%**, coverage **52.25–54.15%**, and omitted-cause recall **93.98–96.12%**. These intervals describe variation in this synthetic design, not deployment confidence intervals.

Known-cause rejection was **1,921/6,935 (27.70%)** on challenge. Scope and mechanism explanations cited **8,665/9,289 (93.28%)** correct support references, and recovered **8,665/14,958 (57.93%)** expected references. All **54,644/54,644** sampled handoff citation appearances were valid. Representative I97 falsely accepts a single trusted distractor when the omitted cause has no remaining local marker. I55 abstains because an unexplained diagnostic signal contradicts the listed candidate. I50 ranks the true candidate first but withholds it because the only matching reading came from a relay. [Complete target matrix](../../benchmark/v3/results/targets.md) · [Examples](../../benchmark/v3/results/examples.json) · [Full final run](../../benchmark/v3/results/final/results.json) · [Full challenge run](../../benchmark/v3/results/challenge/results.json)

Five of the sixteen target point estimates were met: missing-cause recall, false verification, duplicate invariance, evidence ordering invariance, and handoff citation validity. Top-1, Top-3, MRR, selective accuracy, coverage, both attribution targets, all three recovery robustness targets, and ECE missed. The report links both counts and denominators for each target.

## Decision algorithm and calibration

The open-set adapter groups time-valid local signals by service and normalized mechanism, deduplicates observations, and takes the strongest positive and contrary observation per reported independent source. Primary observations add 1.6 points, relay observations 0.65, and unspecified reliability 1.05. Matching normal observations subtract 1.1 times their weight. A bounded trace path and temporal precedence can add small support, but they cannot create local mechanism evidence. The engine compares the strongest unrepresented diagnostic profile against the leading proposal before checking absolute evidence, independent sources and rank margin. Validation selected a 1.55-point floor, 0.30 margin, one source minimum and a 0.70 unknown-to-known score ratio. One trusted source is still sufficient in some cases. That decision explains both preserved coverage and the I97 failure. Older investigations without structured local signals retain the existing evidence model.

The ranker sorts E observations once, groups scoped source evidence, traverses the existing bounded graph, then sorts H candidates. With fixed-size payloads and references, time is bounded by O(E log E + H log H + C), where C is emitted contributions; storage is linear in input plus output. Existing indexed metric comparison remains intact. Dense equal-time conflict reporting still scales with the number of emitted pairs.

Logistic calibration standardizes six features and fits a regularized logistic loss. Isotonic regression uses adjacent-pool merging on the raw heuristic. Alternating validation families selected isotonic, then separate calibration families fitted both final mappings. Brier score is mean squared error of the probability against diagnostic correctness; ECE weights each of ten equal-width bins by its count and absolute probability error. Average precision is a step integral over grouped score ties. Risk coverage uses exact score groups, so large calibration plateaus can skip across a requested coverage.

| Split | Isotonic Brier / ECE | Logistic Brier / ECE | Raw / isotonic risk-coverage area |
| --- | ---: | ---: | ---: |
| Primary final | 0.0244 / 0.0029 | 0.0448 / 0.0504 | 0.0658 / 0.0761 |
| Challenge | 0.1150 / 0.0884 | 0.1033 / 0.0586 | 0.1507 / 0.2148 |

On challenge the selected mapping reaches 57.71% coverage at 87.11% accuracy for both the requested 25% and 50% coverage points because of a tied score block. At the 75% request the next block reaches 84.91% coverage and 66.61% accuracy. At the 90% request the next block reaches 100% coverage and 56.56% accuracy. No whole calibrated score block reached 90% selective accuracy. Raw ordering reached **51.77% coverage at ≥90% accuracy** and **33.12% at ≥95%**. The separate missing-cause score had AUROC **0.951** and average precision **0.854** with 1,741 positives. Both calibrated models are evaluated only as research artifacts. The operational view uses evidence points. No conformal or exchangeability guarantee is asserted. [Reliability plot](../../benchmark/v3/results/figures/reliability.svg) · [Risk and coverage](../../benchmark/v3/results/figures/risk-coverage.svg)

## Active evidence acquisition

Available actions contain only measurement type, service and relative cost. The policy scores shortages, candidate disagreement, unexplained services and compatibility with the candidate modality, divided by the square root of cost. It receives neither hidden observations nor truth. Upon selection the environment reveals the corresponding observation. A known censored case becomes eligible only if acquisition exposes diagnostic telemetry for a true candidate. Application recommendations are manual and do not contact instrumentation.

| Policy | Correct at 0 | At 1 | At 2 | At 3 | At 5 | Coverage at 5 | Cost per correct at 5 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Random | 213 | 216 | 221 | 224 | 233 | 62.00% | 26.79 |
| Cheapest | 213 | 211 | 210 | 214 | 218 | 58.75% | 15.84 |
| Fixed priority | 213 | 218 | 229 | 237 | 249 | 66.25% | 24.18 |
| Proposed | 213 | 213 | 215 | 222 | 231 | 61.50% | 20.06 |

All four use the same 400 challenge incidents. The proposed policy resolved 12 additional cases and correctly answered 18 more than its initial state. It cost less per correct answer than fixed and random policies, but fixed priority answered 18 more cases correctly at budget 5 and random answered two more. At budget 1 the proposed policy increased unresolved cases by six. Disconfirming observations can reduce recommendation confidence rather than increase coverage. The synthetic acquisition costs are relative units. [Budget curves](../../benchmark/v3/results/figures/acquisition.svg) · [Budget CSV](../../benchmark/v3/results/experiments.csv)

## Sparse recovery, ablations and robustness

Sparse verification requires at least three distinct baseline times, three degraded times and four post-fix times. When baseline or degraded sample counts are below five, they must consistently straddle the configured threshold. Post-fix samples must cover early and late portions of the validated interval, with at least two late observations and bounded gaps. Clock and ingestion metadata are checked, and no event with uncertainty touching the fix can verify recovery. Median and MAD still govern robust stability, and every observed post-fix sample must meet its threshold for a pass. An entire missing metric remains inconclusive, and required metrics must all pass. No missing sample is imputed.

| Challenge perturbation, n=400 | PR #4 recovery F1 | Revised F1 | Revised assessed |
| --- | ---: | ---: | ---: |
| 10% IID missing | 0.867 | 0.898 | 78.0% |
| 25% IID missing | 0.609 | 0.770 | 64.5% |
| 50% IID missing | 0.158 | 0.410 | 23.5% |
| Consecutive outage | 0.800 | 0.764 | 65.8% |
| Entire required channel missing | 0.082 | 0.082 | 0.0% |
| Delayed observations at cutoff | 0.806 | 0.827 | 70.8% |
| Severity-correlated missingness | 0.350 | 0.701 | 57.8% |
| ±420 s jitter | 0.393 | 0.771 | 66.0% |
| ±720 s jitter | 0.209 | 0.561 | 40.3% |
| Combined shift | 0.152 | 0.573 | 43.0% |

There were **0/5,501** false verified passes on clean challenge and zero on the tested perturbation panels. Each is a finite sample count. Recovery macro-F1 counts a latent pass, partial or failure predicted inconclusive as a miss even when the visible samples cannot justify a determination. Availability and the confusion matrices make that conservative choice inspectable. Long outages caused a measurable F1 regression relative to the strict engine. Complete channel loss properly forced inconclusive across the panel.

In challenge ablations, removing candidate rejection reduced panel omitted-cause recall from 97.14% to **84.29%**. Removing contradiction processing reduced selective accuracy from 91.03% to **83.00%**. Removing graph increased Top-1 from 74.55% to **75.15%**, and neither graph nor temporal ordering improved clean panel ranking. Source-independence removal increased coverage at lower selective accuracy. Calibration and acquisition both had negative findings under shift, as detailed above. Duplicate, observation order, unrelated deployments, correlated relays and incorrect analyst links left the challenge panel decisions invariant at the tested levels. Candidate expansion and combined noise changed decisions. [Recovery confusion](../../benchmark/v3/results/figures/recovery-confusion.svg) · [Missingness](../../benchmark/v3/results/figures/missingness.svg) · [Jitter](../../benchmark/v3/results/figures/jitter.svg) · [Ablations](../../benchmark/v3/results/figures/ablation.svg)

## External telemetry and performance

A bounded RCAEval RE1-OB replay reused the existing wide CSV adapter on four complete labelled case members: two repetitions of network packet loss and two of CPU stress. Each candidate list came from telemetry columns, and the separately published metadata supplied labels and independently confirmed injection timestamps. FixRelay abstained on **4/4** due to missing mechanism-specific modalities; accepted accuracy is undefined. A simple metric relative-change comparator ranked the correct service first in **2/4**. The archive was capped at 34 MB; the 30-second download yielded a usable **5,491,960-byte prefix**, and the four selected telemetry members passed ZIP CRC checks. The sample is not representative of production or even of the full RCAEval corpus. No multimodal external accuracy estimate was made. [Recorded output](../../benchmark/v3/results/rcaeval.json) · [RCAEval data and licensing](https://huggingface.co/datasets/phamquiluan/RCAEval) · [Maintainer documentation](https://github.com/phamquiluan/RCAEval)

Before/after pure timings use separate warmed Node 24.20.0 processes on an Intel Core i3-1215U, eight logical CPUs, 7.73 GiB RAM and Windows build 10.0.26300. The four workloads were 100, 1,000, 5,000 and 10,000 observations. Each stage gets four warmups and 16 measured repetitions. With 16 repetitions both p95 and p99 are the maximum sample. Graph code is shared; the differing timings for that stage illustrate run variability. Heap delta is a post-call allocation proxy rather than peak retained heap.

| Stage at 10,000 observations | PR #4 p95 ms | Revised p50 / p95 / p99 ms | Revised calls/s | Revised p95 heap delta MiB |
| --- | ---: | ---: | ---: | ---: |
| Ranking | 83.79 | 57.82 / 71.74 / 71.74 | 16.78 | 24.06 |
| Graph | 137.26 | 104.10 / 210.44 / 210.44 | 8.76 | 60.06 |
| Recovery | 1.02 | 0.81 / 2.03 / 2.03 | 1,057.15 | 0.89 |
| Handoff | 142.09 | 55.04 / 63.82 / 63.82 | 18.07 | 39.25 |

With isolated MongoDB, revised HTTP intelligence p95 was **11.20, 29.22, 117.35 and 158.78 ms** at the four sizes. The 10,000-observation lean read p95 was **41.63 ms**. This sample includes loopback persistence and serialization. [Paired pure performance CSV](../../benchmark/v3/results/scale-revised.csv) · [PR #4 scale CSV](../../benchmark/v3/results/scale-pr4.csv) · [API CSV](../../benchmark/v3/results/api-scale.csv) · [Latency figure](../../benchmark/v3/results/figures/latency.svg)

## Reproduction and follow-up

On a fresh v3 research worktree, `node benchmark/v3/integrity.js freeze` records the immutable manifest; it refuses to replace an existing manifest. In this repository use `verify` to check all four streams and five splits. `prepare.js` similarly refuses to replace an existing decision file. The supplied decision artifact is used for reproducibility.

```powershell
npm.cmd ci
node benchmark/v3/integrity.js verify
npm.cmd run benchmark:v3 -- development batch 0 48
npm.cmd run benchmark:v3 -- final
npm.cmd run benchmark:v3 -- challenge
node benchmark/v3/audit.js
node --expose-gc benchmark/v3/scale.js pr4
node --expose-gc benchmark/v3/scale.js revised
node benchmark/v3/api-scale.js
node benchmark/v3/report.js
git diff --check
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run test:browser
```

A bounded alternative to the initial archive request is a successful download capped at 34 MB, or a local equivalent that contains the selected complete ZIP members. Run `node benchmark/v3/external-rcaeval.js <archive-or-prefix>`. Local API and browser verification expect `MONGODB_TEST_URI` targeting an isolated test database. No recorded benchmark requires network to reproduce except the external CSV acquisition.

Verification passed in a clean LF checkout of 959c59d with the proposed changes overlaid. Lint and production build succeeded. Vitest reported 48 passes and the expected skipped local .env startup test. All six browser tests passed, including desktop recovery, handoff and replay and mobile missing-cause abstention and evidence recommendations. V1 historical files and both versioned benchmark families passed integrity verification. The working tree passed git diff --check.

Recommended next step: freeze a new modality-shift and candidate-omission validation set with independent source labels and more weak-core cases. Test a two-source or genuinely independent confirmation requirement against the single-source false acceptance case, and compare cost-sensitive acquisition against fixed priority. Use untreated, independently labelled multimodal RCAEval cases for the next external run. Version any resulting calibration separately. Preserve this evaluation as a frozen record of both gains and missed targets.
