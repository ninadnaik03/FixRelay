# Synthetic benchmark v1.0.0 (heldout)

| Metric | Target | Achieved | Numerator / denominator | 95% interval | Met |
| --- | ---: | ---: | ---: | ---: | :---: |
| Root cause Top-1 accuracy | ≥ 85.0% | 100.0% | 155 / 155 | 100.0%–100.0% | Yes |
| Root cause Top-3 recall | ≥ 95.0% | 100.0% | 155 / 155 | 100.0%–100.0% | Yes |
| Mean reciprocal rank | ≥ 0.850 | 1.000 | 155 / 155 | 1.000–1.000 | Yes |
| Selective prediction accuracy | ≥ 95.0% | 100.0% | 154 / 154 | 100.0%–100.0% | Yes |
| Selective prediction coverage | ≥ 70.0% | 85.6% | 154 / 180 | 84.4%–86.1% | Yes |
| Insufficient evidence abstention recall | ≥ 90.0% | 100.0% | 25 / 25 | 100.0%–100.0% | Yes |
| Evidence attribution precision | ≥ 95.0% | 100.0% | 312 / 312 | 100.0%–100.0% | Yes |
| Recovery macro-F1 | ≥ 0.900 | 1.000 | 4 / 4 | 1.000–1.000 | Yes |
| False recovery verification rate | ≤ 2.0% | 0.0% | 0 / 116 | 0.0%–0.0% | Yes |
| Valid handoff evidence references | ≥ 100.0% | 100.0% | 17349 / 17349 | 100.0%–100.0% | Yes |
| Reasoning p95 (ms) | ≤ 200.000 | 0.442 | — / 3600 | — | Yes |
| Top-1 improvement over strongest baseline | ≥ 10.0 pp | 12.9 pp | — / 155 | 9.0 pp–17.4 pp | Yes |

| Method | Top-1 | Top-3 | MRR | Selective accuracy | Coverage |
| --- | ---: | ---: | ---: | ---: | ---: |
| fixrelay | 100.0% | 100.0% | 1.000 | 100.0% | 85.6% |
| checkpoint | 36.1% | 92.9% | 0.629 | 31.6% | 86.1% |
| temporal | 6.5% | 99.4% | 0.514 | 5.6% | 100.0% |
| keyword | 12.3% | 83.2% | 0.446 | 10.6% | 100.0% |
| weighted | 87.1% | 100.0% | 0.935 | 75.0% | 100.0% |
