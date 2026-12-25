
## V5 synthetic telemetry benchmark

Node 24 runs the deterministic V5 simulator and worker-thread evaluator without a database. Use the pilot to verify the execution path, then the full runner and input digest audit to reproduce the aggregate. Workers resume completed shards when the source and configuration match.

```powershell
npm.cmd run benchmark:v5 -- --pilot --workers=2
npm.cmd run benchmark:v5 -- --workers=4
npm.cmd run benchmark:v5:audit
npm.cmd run benchmark:v5:verify -- --from-run
```

The checked-in aggregate can be validated without rerunning the benchmark using `npm.cmd run benchmark:v5:verify`. The evaluator writes generated results and shard checkpoints under the ignored `benchmark/v5/results/` directory. Aggregate verification compares the reproduced ranking, acceptance and risk-coverage results to the checked-in values. Timing depends on the host and is omitted from the aggregate.
