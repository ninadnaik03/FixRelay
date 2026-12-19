# V3 denominator clarification

The 10,000-case v3 challenge was replayed against the PR #5 snapshot. Top-k, MRR, selective accuracy, coverage, omission recall, attribution metrics and the recovery confusion matrix reproduced exactly.

| V3 challenge population | Cases | Abstentions | Rate |
| --- | ---: | ---: | ---: |
| All listed causes | 8,259 | 3,030 | 36.687% |
| Observable listed causes | 6,935 | 1,921 | 27.700% |
| Censored listed causes | 1,324 | 1,109 | 83.761% |
| Omitted causes | 1,741 | 1,657 | 95.175% |
| All cases | 10,000 | 4,687 | 46.870% |

The v3 protocol defined known-cause rejection on the observable listed subset. The report's shorter phrase could be read as referring to every listed case. Both rates are correct for their respective denominators. The difference is 1,109 censored abstentions and 1,324 censored cases. The v3 archive is unchanged. V4 reports both measures by name.

The verification script hashes the PR #5 baseline modules after UTF-8/LF canonicalization and compares them against blobs at 8d578bc. It also runs the LF/CRLF-compatible preservation check and verifies the prior manifests. [Replayed statistics and snapshot hashes](../../benchmark/v4/results/prior-audit.json)
