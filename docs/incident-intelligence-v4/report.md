# FixRelay v4 research and engineering report

V4 ranked the true listed cause first in 13,288 of 17,296 challenge incidents (76.83%). This was 36.20 percentage points above PR #5 on the same cases and 1.84 points below the learned baseline. The operating policy accepted 65.25% of cases at 88.21% accuracy and rejected 92.34% of omitted causes. Five of fifteen challenge targets were met. The largest remaining gaps are selective accuracy and coverage, severe missingness, and external multi-modal validation.

## Baseline audit and integrity

PR #5 was preserved as ten normalized source files from `8d578bc`. The audit reproduced the archived v3 challenge confusion matrix and published ranking and selective counts. Its 27.70% known-cause rejection uses 1,921 abstentions among 6,935 observable listed-cause cases. The 36.69% alternative includes censored cases: 3,030 among all 8,259 listed-cause cases. Of 1,324 censored listed-cause cases, 1,109 abstained. V4 outputs both rates. The v1, v2 and v3 artifacts and checksums were preserved. See [the denominator audit](v3-denominators.md).

| Split | Family configurations | Generated incidents |
| --- | ---: | ---: |
| Development | 1,000 | 20,000 |
| Validation | 750 | 15,000 |
| Calibration | 750 | 15,000 |
| Final | 1,500 | 30,000 |
| Distribution-shift challenge | 1,000 | 20,000 |
| Total | 5,000 | 100,000 |

The manifest verifies 20 requested category counts, 20 variations per family, 5,000 distinct structural signatures, 100 disjoint cohorts and no exact within-split observed-input duplicates. [Category counts](../../benchmark/v4/results/distribution.csv) and [manifest](../../benchmark/v4/manifest.json) give the full breakdown. The supplemental duplicate audit found 100,000 distinct items after stripping evidence and hypothesis IDs and annotation links. It preserves service names, timestamps and observation values. Structural similarity is measured separately. [Duplicate audit](../../benchmark/v4/results/observed-duplicates.json).

Cohorts group graph and intervention architecture before fold assignment. Primary cases combine service topology, propagated faults, separately drawn distractors, interventions, and telemetry windows. The challenge implements its own topology construction, bounded propagation, and telemetry distributions. Every fold uses a separately assigned topology vocabulary. The simulator generates latent causes, observability, and recovery labels. Cases export a separate projection of available evidence and candidates for scoring. Neither the learner nor the hand-written policy receives held-out labels, hidden action values, category or family IDs. The acquisition simulator reveals readings only after the policy selects an affordable action.

The typed structural signature records graph role and edge descriptors, binned delays, and intervention descriptors. For each of 2,500 held-out families the audit compares its token set with the 2,500 pre-evaluation families and records maximum Jaccard similarity. The final median and p90 were 0.279 and 0.667. The challenge values were 0.114 and 0.175. Under this representation neither split had a value at or above 0.90, or an exact match. Deliberately disjoint template vocabularies contribute to this separation. This metric cannot detect equivalent mechanisms with different encodings. The benchmark represents 5,000 configured structural signatures built from shared simulation code, and 100 coarser architectural/intervention cohorts.

On the fixed 1,000-case challenge panel the metadata-only and label-permuted controls reached 6.94% and 7.06% Top-1. Candidate count alone detected omitted causes at AUROC 0.505. Candidate order and annotation removal left the reported ranking and acceptance rates unchanged. Candidate-ID remapping changed Top-1 by one case because exact score ties use the opaque candidate ID. The scored outcome invariance check compares the leading candidate, acceptance decision and recovery state. The fixed panel omits weaker variations and only visits certain candidate counts. Its 90.16% Top-1 and 95.27% selective accuracy overstate the full challenge. A separate 400-case panel with deterministic random per-family indices gave 77.65% Top-1, 85.40% selective accuracy and 68.50% coverage. The original experiment outputs remain frozen.

## Diagnosis, calibration and ranking

V4 groups comparable local diagnostic observations by service and mechanism. An explicit instrument signal takes precedence over a scoped lexical match. After semantic deduplication it uses the strongest support and strongest contradiction per originating source, with extra weight for agreement across modalities. Comparable normal readings reduce support. Temporal precedence can add a small ranking contribution only when the event uncertainty intervals separate. Bounded graph paths are available in experiments. Graph construction, navigation and dependency explanations remain in the workspace.

The diagnosis exposes evidence points, signed citations and a separate acceptance decision. The policy tests absolute support, runner-up margin, originating-source count, and the strongest unrepresented local profile. A strong unrepresented profile can trigger suspected missing cause even if one listed candidate looks plausible. Old unstructured records fall back to the earlier engine. Operational evidence recommendations use visible source novelty, candidate ambiguity, unexplained services and acquisition cost. Replay applies the same diagnosis to the available evidence prefix; users can temporarily exclude an observation. The application publishes measured synthetic results in a dedicated Documentation chapter.

For \(N\) observations and \(H\) candidate hypotheses, canonical sorting and candidate ranking cost \(O(N\log N + H\log H)\). Source aggregation is indexed by service, mechanism and origin. Materializing explanation contributions also costs time and memory proportional to the citations emitted across all candidates. A graph ablation adds indexed edge construction and a bounded breadth-first traversal from the incident service. Recovery indexes observations by measurement family and evaluates observed windows and stability bands. The audit enumerates held-out versus fit families in \(O(F_{held}F_{fit})\) comparisons on compact structural tokens.

| Method | Final Top-1 | Challenge Top-1 | Challenge Top-3 |
| --- | ---: | ---: | ---: |
| Random ranking | 9.35% | 9.12% | 27.43% |
| Temporal proximity | 46.94% | 41.47% | 66.15% |
| Keyword relevance | 14.07% | 14.19% | 33.27% |
| Evidence weighting | 46.13% | 41.11% | 63.91% |
| Scoped signal count | 71.40% | 63.46% | 83.65% |
| Learned linear ranker | 81.84% | 78.67% | 92.62% |
| Archived PR #5 | 51.04% | 40.63% | 54.86% |
| V4 | 80.11% | 76.83% | 89.09% |

All methods use the same candidate pools and projected observations. Baseline ranking methods always answer; the learned ranker has 67.99% all-case correctness on challenge. Top-k and MRR use all listed causes, including censored cases; any true listed cause can score in simultaneous incidents. Selective accuracy uses all accepted cases, including incorrectly answered censored or omitted cases. Coverage uses every case. Attribution precision uses cited accepted direct evidence, and recall uses all eligible labelled evidence including missed citations on abstentions. Recovery macro-F1 averages four class F1 values. A rate whose denominator is zero is recorded as undefined.

Challenge Top-1 95% family bootstrap interval was 76.34–77.42%. The rise over PR #5 was 36.20 points (35.29–37.02), and the gap to the learned baseline was −1.84 points (−2.08 to −1.60). Selective accuracy interval was 87.74–88.75%, coverage 64.62–65.84%, and omitted-cause rejection 91.25–93.55%. Intervals use 250 paired family-level resamples within incident category. They characterize variation within the simulator. On the exploratory challenge subset limited to vocabulary shared with PR #5, V4 ranked 138/182 (75.82%) first versus 125/182 (68.68%). The full comparison includes mechanisms the earlier engine was not designed to recognize.

The policy met both selection constraints on validation with 10,281/11,049 correct accepted cases (93.05%), 73.66% coverage, and 1,318/1,385 omitted causes rejected (95.16%). Final achieved 92.24% selective accuracy, 64.14% coverage and 96.19% omission rejection. Challenge known-cause rejection was 3,698/16,018 among observable listed cases (23.09%) and 4,453/17,296 including censored cases (25.75%).

Calibration is offline. A lightweight logistic and isotonic mapping was compared on disjoint validation cohorts, and both were refitted on the distinct calibration fold. Logistic was selected by validation Brier score before held-out evaluation. Final Brier/ECE/NLL were 0.0645/0.0519/0.2091 for logistic and 0.0660/0.0068/0.1891 for isotonic. Under challenge shift, logistic yielded 0.1005/0.0654/0.3062 and isotonic 0.0986/0.0191/0.2792. Grouped challenge risk-coverage area decreased from 0.0909 for raw heuristic ordering to 0.0879 after logistic calibration. The heuristic is compared by ordering because its raw values are evidence points. At requested 50%, 60%, 70%, 75%, 80%, 90% and 95% coverage, the next attainable full tie groups had calibrated risks of 3.92%, 8.12%, 14.47%, 18.05%, 19.59%, 26.32% and 30.25%. Maximum measured coverage at 85%, 90% and 95% selective accuracy was 70.41%, 61.68% and 54.34%. Omitted-cause AUROC was 0.9755 and average precision 0.9077. Operational probabilities remain disabled.

## Ablations, recovery and acquisition

On the fixed challenge panel, graph-free Top-1 was 90.16%, one-hop was 90.28%, multi-hop 90.16%, and weighted paths 89.70%. Independent-source and temporal contributions showed no aggregate Top-1 change on this panel. Removing contradiction handling improved Top-1 to 93.06% while decreasing omitted-cause rejection from 95.59% to 94.85%. Disabling explicit rejection reduced omitted-cause rejection to 63.24%. The weaker exploratory panel provides a separate sensitivity result. See the [full ablation records](../../benchmark/v4/results/challenge/results.json) and [exploratory panel](../../benchmark/v4/results/panel-sensitivity.json).

V4 recovery extends event-time tolerance and can recognize a well-supported late relapse with sparse telemetry. It retains uncertainty-safe phase membership, minimum defensible windows, stability requirements, and missing-channel abstention. No observations are imputed. The clean challenge confusion matrix has 7,044 verified passes, 1,959 true passes classified as partial, one failed recovery classified as partial, and zero false passes among 10,997 non-pass cases. Class precision, recall and F1 are in the machine-readable output. Synthetic absolute counts are descriptive.

| Stress treatment (fixed 1,000-case challenge panel) | PR #5 macro-F1 | V4 macro-F1 | V4 non-inconclusive |
| --- | ---: | ---: | ---: |
| 10% random missing | 0.912 | 0.918 | 82.6% |
| 25% random missing | 0.832 | 0.855 | 75.9% |
| 50% random missing | 0.424 | 0.518 | 32.9% |
| Prolonged outage | 0.790 | 0.835 | 73.6% |
| Complete required channel loss | 0.073 | 0.073 | 0.0% |
| Delayed arrival | 0.831 | 0.867 | 76.8% |
| Severity-correlated loss | 0.763 | 0.797 | 68.9% |
| ±420 s event-time jitter | 0.877 | 0.912 | 81.9% |
| Combined dropout, jitter and candidate expansion | 0.649 | 0.767 | 65.5% |

At 50% loss in the 400-case exploratory panel, recovery macro-F1 was 0.596 versus 0.483 for PR #5. The exploratory timestamp sweep found V4 0.905 versus 0.841 at ±660 seconds. Context-only coincidental deployments and false analyst annotations left outcomes unchanged on that panel. Injecting five local distractor observations from the same source reduced Top-1 from 77.65% to 74.50%, and selective accuracy from 85.40% to 84.05%. This is a shared-origin noise intervention, distinct from byte-identical observation duplication. Both frozen panels report duplicate and observation-order invariance on all cases.

All acquisition policies start at 745 correct accepted cases on the fixed panel. Correct accepted cases after 1/2/3/5/10 additional measurements were:

| Policy | 1 | 2 | 3 | 5 | 10 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Random | 745 | 750 | 750 | 753 | 764 |
| Cheapest | 746 | 747 | 747 | 748 | 752 |
| Fixed priority | 746 | 750 | 751 | 756 | 765 |
| PR #5 | 754 | 758 | 762 | 768 | 775 |
| V4 | 748 | 750 | 754 | 769 | 789 |

At ten measurements V4 gained 44 correct diagnoses, added a net 28 accepted cases, reduced incorrect acceptances by 16, left 190 unresolved, and spent 670 synthetic cost units per additional correct diagnosis. With a 20-unit cap per incident V4 reached 779 correct, PR #5 773, and fixed priority 760. The exploratory panel shows the same budget dependence: V4 trailed PR #5 at budgets two and three, then reached 268 versus 258 at budget ten. These are simulator costs. The UI offers recommendations for manual evidence collection.

## External telemetry and performance

The RCAEval adapter explored a bounded 5.49 MB cached RE1-OB archive prefix. Nine selected injected faults were accessible, parsed, and eligible: five packet-loss faults on adservice and four CPU faults on currencyservice. Service candidates came from observed metric names. The dataset label index was matched after diagnosis and used only for scoring. Both engines abstained in all nine, with zero coverage and undefined selective accuracy. A relative-change metric-only baseline ranked the known service first in 2/9 and in the top three in 4/9. The available prefix has metrics only and the evaluated engine needs corroborating local channels; the official multi-modal record bundles were not evaluated in this bounded run. [RCAEval archive](https://zenodo.org/records/14590730), [dataset label index](https://huggingface.co/datasets/phamquiluan/RCAEval).

Pure and HTTP measurements ran in separate warm processes on Windows, Node 24.20.0, Intel Core i3-1215U, eight logical processors and 7.73 GiB memory. Pure measurements used three warm-ups, sixteen measured operations through 10,000 observations, and nine at 25,000 observations with opt-in GC between operations. HTTP used two warm-ups and nine timed operations backed by MongoDB isolated to fixtures created for this run. With nine samples, nearest-rank p95 and p99 are both the maximum. Heap numbers are positive pre/post operation deltas; the artifacts also record RSS.

| 25,000 observations | PR #5 p95 | V4 p95 |
| --- | ---: | ---: |
| Ranking | 130.66 ms | 151.89 ms |
| Graph construction | 356.56 ms | 191.77 ms |
| Recovery | 1.81 ms | 1.87 ms |
| Handoff | 127.93 ms | 208.69 ms |
| HTTP intelligence | 556.37 ms | 565.65 ms |

Graph throughput rose from 3.61 to 6.31 operations/s. Graph p95 heap growth dropped from 52.74 to 35.13 MiB. Exact graph output equivalence is covered by regression tests. Ranking and handoff became costlier. The HTTP comparison uses the equivalent archived Express handler with the same model for PR #5. Measurements at all workload sizes and their p50, p95, p99, throughput and memory details are included in `scale-*.csv/json` and `api-*.csv/json`.

## Reproduce and verify

Use Node 24, npm and a dedicated MongoDB test instance. The evaluation lock fixes source digests and the pre-evaluation decision. `freeze`, `prepare` and the executable `seal.js` are freeze-authoring operations for a fresh experimental directory; comparison against this version uses the shipped locks. No final or challenge labels influenced method selection. The research workload is run separately from standard CI.

```powershell
npm.cmd ci
node benchmark/v4/prior-audit.js
node benchmark/v4/integrity.js verify
node benchmark/v4/observed-duplicate-audit.js
node --input-type=module -e "import {verifySeal} from './benchmark/v4/seal.js'; verifySeal()"
npm.cmd run benchmark:v4 -- development batch 0 64
npm.cmd run benchmark:v4 -- final
npm.cmd run benchmark:v4 -- challenge
node benchmark/v4/panel-sensitivity.js
node benchmark/v4/stress-sensitivity.js
node --expose-gc benchmark/v4/scale.js pr5
node --expose-gc benchmark/v4/scale.js revised
$env:MONGODB_TEST_URI = 'mongodb://127.0.0.1:27017/fixrelay_test'
node benchmark/v4/api-scale.js pr5
node benchmark/v4/api-scale.js revised
node benchmark/v4/external.js node_modules/.cache/fixrelay-v3/re1-ob.zip
node benchmark/v4/report.js
git diff --check
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run test:browser
```

For the optional external command, supply a bounded RE1-OB ZIP or prefix containing the named members. The command checks the archive entries, injection-time metadata and per-case CSV digests. To resume interrupted final or challenge studies pass `resume` after the split name. Final and challenge used 400,000 clean scorer calls across eight methods. Secondary experiments used 20,000 ablation evaluations, 60,000 robustness evaluations and 15,000 negative-control evaluations. Acquisition used 62,500 incident-policy trajectories across count and cost budgets with multiple ranking calls per trajectory. These runs repeatedly evaluate fixed incident IDs.

The clean LF overlay passed lint, build and six browser tests covering creation, evidence, diagnosis, graph, recovery, replay/counterfactual, documentation and handoff at 390, 768, 1440 and 1920 px. The initial clean unit/API/persistence run passed 55 tests and skipped the existing startup test because there was no root `.env`. The full suite then passed all 56 with a test-only `.env` in the disposable overlay pointing at the isolated MongoDB database. Both historical checks and the v4 manifests verified in the clean overlay.

## Artifacts and remaining questions

- [Frozen protocol](../../benchmark/v4/protocol.md), [audit](../../benchmark/v4/results/prior-audit.json), [final results](../../benchmark/v4/results/final/results.json), [challenge results](../../benchmark/v4/results/challenge/results.json), [targets and denominators](../../benchmark/v4/results/targets.md), [figures](../../benchmark/v4/results/figures) and [failure cases](../../benchmark/v4/results/failures.json).
- Challenge example V1058 accepted an apparently supported distractor with the true cause omitted. In V1006 the true cause ranked second, and the engine withheld a diagnosis because the alternatives were too close. The recovery confusion matrix records the partial and inconclusive outcomes. No false passes were observed.
- The learned comparator ranks better than V4 on this distribution. A follow-up needs a prospectively selected, balanced robustness panel and a blind multi-modal external dataset, followed by a selective head for the learned ranker and engineering work on repeated handoff scoring. The synthetic family signatures and intervals describe the benchmark design. External benchmark coverage remains insufficient to infer operational accuracy.
