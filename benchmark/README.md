# Benchmark map

These are reproducible research generations, not parallel production implementations. The operational API uses `server/src/domain/` through `server/src/routes/investigations.js`. The public benchmark view reads a compact projection of frozen v4 outputs; it does not run an evaluation in the browser.

| Generation | Population | Start here | Status |
| --- | ---: | --- | --- |
| V1 | 240 synthetic cases | [Protocol](v1/protocol.md), [report](../docs/evaluation.md) | Historical baseline |
| V2 | 6,000 synthetic incidents | [Protocol](overnight/protocol.md), [report](../docs/overnight/report.md) | Historical comparison |
| V3 | 50,000 synthetic incidents | [Protocol](v3/protocol.md), [report](../docs/open-set/report.md) | Historical open-set comparison |
| V4 | 100,000 synthetic incidents | [Protocol](v4/protocol.md), [report](../docs/incident-intelligence-v4/report.md) | Current published evaluation |

Each generation keeps its own generators, frozen inputs, labels, manifests, and generated results for reproduction. Some `benchmark/v4/pr5/` modules are frozen comparator copies. Do not consolidate them with operational domain modules or edit sealed sources without a new evaluation protocol. To verify v4 inputs without regenerating the benchmark, run `node benchmark/v4/integrity.js verify`. The [evaluation lock](v4/results/evaluation-lock.json) also fingerprints selected algorithm and evaluation sources. Full evaluation scripts are documented in each protocol and report; they are substantially more expensive than integrity verification.
