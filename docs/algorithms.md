# Incident reasoning and recovery

## Current operational diagnosis

The workspace calls `diagnose` in `server/src/domain/intelligence.js`. With structured local evidence, v4 groups diagnostics by environment, service, normalized mechanism and independent origin. It retains the strongest positive and negative observation per origin, applies channel agreement and contradiction terms, and compares unrepresented profiles against listed candidates. A temporal bonus requires non-overlapping event uncertainty intervals. Operational v4 uses graph-free ranking by default, while the graph remains available for inspection. Without structured local evidence, the earlier open-set compatibility path runs.

The selected operational policy requires a direct profile score of at least 1.12, one independent origin, and a lead of at least 0.40 points, subject to the omitted-cause and contradiction rules. See the [v4 implementation and research report](incident-intelligence-v4/report.md). The earlier thresholds below are historical.

## Historical evidence and candidate ranking

FixRelay derives results from saved observations and analyst assertions. Metric degradation requires a finite value and baseline, name, unit and window. The default is value above baseline. Set metric payload `direction` to `above` for metrics where a decrease signals degradation. Correlation findings show the closest same-scope deployment within the preceding hour. Same-time comparable metrics with different values generate conflicts. Repeated measurements at different times are ordinary telemetry.

The ranker indexes canonical observations by type, service, environment, normalized instant and recursively ordered payload. IDs and source labels do not independently increase weight. The first stored occurrence is canonical. Links to duplicate records resolve to that ID. Per candidate, each evidence type contributes at most its strongest positive and strongest negative link. Context remains weak even when many measurements repeat. Records changed materially in both time and content may still describe the same event. This index does not attempt semantic similarity.

- **Source reliability.** Base weights are 2.3 for traces, 2 for logs, 1.3 for deploys, 1 for metrics and 0.35 for notes. Missing source or provenance multiplies the weight by 0.75. This is a heuristic for evidence class and documentation, with no independent source authentication.
- **Relevance.** Candidate scope and observation environment must agree with the investigation. Candidate service observations receive full weight. Observations at the impacted service receive 0.75 weight for an upstream candidate with a directed path. Other observations carry zero weight. A linked timestamped log or trace supplies diagnostic support. A linked deploy can contribute directly when scope also contains diagnostic corroboration. Other evidence contributes at 20% weight as context. A comparable conflicting metric contributes only 10% of that context weight and adds a cited conflict penalty.
- **Dependencies.** A trace with `payload.peerService` records a directed caller-to-callee edge. The ranker computes shortest paths from the impacted service, using up to three hops and trace times within an hour of observed onset when onset is available. A corroborated candidate on a path gains up to 1.05 points, divided by hop count. Graph edges describe observed calls, not propagation of a known failure. The displayed graph includes trace edges outside the onset window for inspection.
- **Contradiction.** Explicit opposition takes precedence if the same canonical observation is linked both ways. The strongest opposing observation per type subtracts 1.35 times its relevant weight. Disagreement within comparable telemetry also reduces ranking points.
- **Timing.** At most one linked event contributes a maximum of 0.65 points, decaying linearly over one hour before onset. The term needs a scoped diagnostic link and a comparable symptom anchor. Timing and context alone cannot clear the diagnostic gate.
- **Abstention.** The highest candidate needs a scoped diagnostic link, at least 1.5 direct evidence points after contradiction penalties, and a lead of at least 0.85 points. Exact ties use stable hypothesis ID for display and cause abstention. Confidence for risk-coverage is the smaller of the direct evidence surplus and margin surplus. All scores are heuristic, without probability calibration.

For E observations, T trace edges, H candidates and L total explicit links, indexing and traversal are linear in E + T at fixed payload size. Sorting symptom candidates takes O(E log E). Per-candidate temporal ordering is O(L log L) as an upper bound. Final ranking is O(H log H). Displayed correlation findings compare metric pairs and scan deploys per metric, taking O(M² + M D) before sorting for M metric and D deploy records. The warm benchmark times the ranker separately from displayed findings, persistence and rendering.

## Recovery from named, undated windows

A statistical assessment requires three distinct named windows, with at least five cited observations at distinct timestamps in each. The observations must match the investigation service and environment and the assessment metric and unit. Windows must be ordered and disjoint. Equal values at the same timestamp count once. Different values at that timestamp are a conflict. Inline summary arrays cannot replace cited measurements. Each window is summarized by its median and median absolute deviation (MAD).

The baseline median must be healthy and the degraded median unhealthy. Their separation must exceed twice the larger MAD. A pass requires every post-fix sample to meet the threshold. The post-fix median plus two MAD in the unhealthy direction must also meet the threshold and fall within baseline tolerance. The tolerance is the larger of two baseline MAD and a quarter of the degradation gap. The median of the latter half of the post-fix window must also be within tolerance. A healthier value than baseline is allowed. Mixed observations or material improvement without stability yield partial. Persistent degradation yields fail. Missing, incomparable, overlapping or contradictory windows yield inconclusive.

Across required metrics, all statistical passes yield `verified: true`. Mixed passes and failures or any partial result yield partial, unless any metric is inconclusive. A legacy two-point pass remains visible and carries `verified: false`. Each assessment uses O(E + S log S) time and O(S) extra space for E evidence records and S linked observations. These summaries have no inferential guarantee under autocorrelation, selection bias, stale telemetry or unrepresentative metric thresholds. The five-sample minimum is a floor and the window labels depend on correct operator attribution.

## Handoff

Each handoff includes observed facts, ordered hypotheses with signed contributions, cited contradictions, missing coverage, verified GitHub changed files, proposed repair steps and tests, and recovery and rollback criteria. File paths are the saved verification results for the supplied commit. Relevance to a candidate and the effect of a future fix require engineering review.

## Clock-aligned telemetry and chronological replay

The application adds an open-set diagnostic pass for producer-declared local signals, and allows sparse verification for clock-aligned telemetry. See the [v3 algorithms, comparative results and limits](open-set/report.md). The original ranking and recovery entry points remain available to replay v1 and v2.

The archived v2 engine used a two-point direct evidence gate and a 1.45-point lead. The [v2 report](overnight/report.md) records the distribution shift that affected that version. The current structured path uses the v4 policy described above.

Clock-aligned recovery applies event time minus the source clock offset. It considers both ends of the reported uncertainty interval before assigning a cited sample to a configured phase. Post-fix readings must be entirely after the fix. The deployed sparse path requires a 40% post-fix span, at least two distinct readings from 46% of the window onward, and additional checks for early and late coverage and excessive gaps. The adaptive path may report sustained failure or relapse even when the observations cannot justify a pass.

Replay uses the latest of normalized event availability, ingestion and saved addition. Hypothesis and recovery snapshots inherit dependencies on the availability of their cited records. Live investigation metadata is current scope. Older records without creation history consume a conservative reconstruction rule. Excluding evidence derives a temporary snapshot using the same ranking and recovery code.
