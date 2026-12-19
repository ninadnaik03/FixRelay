# Measured v2 results

## Challenge targets

| Metric | Target | Observed | Numerator / denominator | Met |
| --- | ---: | ---: | ---: | :---: |
| Challenge Top-1 | ≥ 80.00% | 77.67% | 699 / 900 | No |
| Challenge Top-3 | ≥ 92.00% | 87.89% | 791 / 900 | No |
| Selective accuracy | ≥ 95.00% | 75.37% | 664 / 881 | No |
| Selective coverage | ≥ 75.00% | 88.10% | 881 / 1000 | Yes |
| Recovery macro-F1 at ±120 s | ≥ 80.00% | 99.35% | 3.974 / 4 | Yes |
| Recovery macro-F1 at 25% missing | ≥ 80.00% | 67.46% | 2.699 / 4 | No |
| False recovery verification | ≤ 2.00% | 0.00% | 0 / 600 | Yes |
| Duplicate invariance, 1× | ≥ 100.00% | 100.00% | 1000 / 1000 | Yes |
| Duplicate invariance, 3× | ≥ 100.00% | 100.00% | 1000 / 1000 | Yes |
| Evidence ordering invariance | ≥ 100.00% | 100.00% | 1000 / 1000 | Yes |
| Top-1 gain over strongest baseline | ≥ 10.00 pp | 31.56 pp | — | Yes |

## Diagnosis comparison

| Method | Final Top-1 | Challenge Top-1 | Challenge Top-3 | Challenge MRR |
| --- | ---: | ---: | ---: | ---: |
| Revised FixRelay | 82.44% | 77.67% | 87.89% | 0.843 |
| Previous FixRelay | 65.87% | 44.44% | 78.56% | 0.642 |
| Random ranking | 8.55% | 11.44% | 30.00% | 0.289 |
| Temporal proximity | 48.92% | 13.00% | 72.11% | 0.461 |
| Keyword relevance | 10.22% | 14.67% | 27.33% | 0.302 |
| Evidence weighted | 53.46% | 46.11% | 73.67% | 0.633 |

## Diagnostic attribution and selective errors

| Metric | Final | Challenge |
| --- | ---: | ---: |
| mrr | 86.73% | 84.32% |
| macroTop1 | 81.85% | 77.67% |
| abstention | 91.86% | 15.93% |
| censoredAbstention | 92.39% | 25.27% |
| absentAbstention | 90.76% | 6.00% |
| precision | 88.87% | 85.90% |
| recall | 58.74% | 61.71% |
| handoffValidity | 100.00% | 100.00% |
| handoffCompleteness | 100.00% | 100.00% |
| f1 | 99.47% | 99.35% |
| Risk coverage area | 0.0638 | 0.0967 |

## Robustness

| Perturbation | Final Top-1 | Final recovery F1 | Challenge Top-1 | Challenge selective accuracy | Challenge recovery F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| missing-10 | 80.67% | 0.903 | 75.89% | 74.48% | 0.924 |
| missing-25 | 76.35% | 0.693 | 71.78% | 74.05% | 0.675 |
| missing-50 | 64.89% | 0.163 | 60.22% | 71.26% | 0.143 |
| duplicate-1x | 82.44% | 0.995 | 77.67% | 75.37% | 0.993 |
| duplicate-3x | 82.44% | 0.995 | 77.67% | 75.37% | 0.993 |
| jitter-30s | 82.44% | 0.995 | 77.33% | 74.71% | 0.993 |
| jitter-120s | 82.41% | 0.995 | 76.78% | 74.44% | 0.993 |
| jitter-420s | 82.18% | 0.444 | 76.78% | 74.32% | 0.701 |
| evidence-order | 82.44% | 0.995 | 77.67% | 75.37% | 0.993 |
| ingestion-delay | 82.44% | 0.995 | 77.67% | 75.37% | 0.993 |
| unrelated-deployment | 82.44% | 0.995 | 77.67% | 75.37% | 0.993 |
| misleading-annotations | 82.41% | 0.995 | 77.67% | 75.37% | 0.993 |
| candidate-expansion | 73.14% | 0.995 | 77.67% | 74.34% | 0.993 |
| dependency-corruption | 82.44% | 0.995 | 77.67% | 75.77% | 0.993 |
| combined | 67.08% | 0.688 | 69.56% | 72.34% | 0.671 |

## Component ablations

| Removed | Final Top-1 | Challenge Top-1 | Challenge selective accuracy | Challenge coverage |
| --- | ---: | ---: | ---: | ---: |
| graph | 82.26% | 77.89% | 77.38% | 86.20% |
| temporal | 82.10% | 77.67% | 74.31% | 83.30% |
| contradiction | 81.73% | 74.11% | 69.89% | 95.00% |
| reliability | 82.44% | 77.67% | 75.37% | 88.10% |
| deduplication | 80.93% | 77.67% | 75.45% | 88.40% |
| abstention | 82.44% | 77.67% | 69.90% | 100.00% |
| propagation | 82.52% | 77.89% | 76.84% | 86.80% |
