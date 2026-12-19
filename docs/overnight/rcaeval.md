# RCAEval feasibility

RCAEval includes 735 injected-fault cases from three microservice applications. RE1 is metric-only. RE2 and RE3 add multimodal telemetry in most archives. Ground truth is supplied as root-cause service and indicator metadata. The Zenodo listing totals 5.2 GB, with a 31 MB smallest RE1 archive and multimodal archives up to 2.8 GB. The maintainers' Hugging Face dataset card declares MIT and describes per-case Parquet files plus a separate label index. [Paper](https://arxiv.org/abs/2412.17015) · [Zenodo record](https://zenodo.org/records/14590730) · [Dataset card and license](https://huggingface.co/datasets/phamquiluan/RCAEval)

The standalone adapter supports the documented wide metric CSV. It reads the separately supplied injection time, uses measured pre-injection medians, maps column service prefixes to candidate services, caps the consumed samples and emits no analyst links. Its test uses a small format fixture. A second run used the 557 KiB quick-start CSV downloaded from the repository's own helper with a 1 MiB cap. It produced 456 observations, 13 candidate services and a tied abstention. The file digest is captured in the result. The affected service parameter `frontend` came from the observation context supplied to this probe. The quick-start example publishes another algorithm's output, which cannot substitute for a labelled reference. [Maintainer quick start](https://github.com/phamquiluan/RCAEval#quick-start) · [Observed adapter result](../../benchmark/overnight/results/rcaeval-sample.json)

```powershell
curl.exe --fail --location --max-filesize 1048576 --max-time 18 --output rcaeval-sample.csv https://github.com/phamquiluan/baro/releases/download/0.0.4/simple_data.csv
node benchmark/overnight/rcaeval.js rcaeval-sample.csv 1692569339 frontend
```

External ranking accuracy remains unmeasured. Metric-only records have no scoped log or trace diagnostics for the current acceptance gate. A representative multimodal evaluation would need a separately bounded, labelled subset, a Parquet or CSV export path with service and trace mapping, and time-censored candidate construction. No sample label was inferred from a filename, and no larger archive was downloaded.
