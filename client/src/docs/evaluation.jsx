import React from 'react';
import data from 'virtual:fixrelay-research';
import v1 from '../../../benchmark/results/heldout/app-summary.json';
import v3 from '../../../benchmark/v3/results/app-summary.json';
import { ResearchChart, explanations } from '../Research.jsx';
import { CodeBlock, DocLink, Flow, Note, Source, Sources, Table, section } from './blocks.jsx';

const n = (value) => value.toLocaleString('en-US');
const percent = (value) => (value * 100).toFixed(2) + '%';
const fraction = (value) => percent(value.value) + ' · ' + n(value.num) + '/' + n(value.den);
const generationLinks = [
  ['v1', 'synthetic-benchmark', 240, '48 mechanism families with five variants each.'],
  ['v2', 'historical-v2', 6000, '5,000 primary incidents plus 1,000 independently generated challenge incidents.'],
  ['v3', 'open-set-evaluation', v3.total, '1,000 declared families with open-set diagnosis, calibration and acquisition evaluation.'],
  ['v4', 'incident-intelligence-evaluation', data.totals.incidents, '5,000 scenario family configurations assigned in 100 architecture and intervention cohorts.'],
];
function Generations() {
  return <Table caption="Research timeline · each version defines its own population"
    headings={['Version', 'Generated incidents', 'Experimental change']} rows={generationLinks.map(([version, slug, count, aim]) =>
      [<DocLink to={slug}>{version}</DocLink>, n(count), aim])}/>;
}
const splitLabels = { development: 'Development', validation: 'Validation', calibration: 'Calibration', final: 'Final', challenge: 'Shifted challenge' };
const splitPurpose = {
  development: 'Design methods and fit the development ranker.',
  validation: 'Select the decision policy and choose a calibration mapping on separate validation cohorts.',
  calibration: 'Refit calibration mappings on the dedicated fold.',
  final: 'Evaluate frozen methods on the primary simulation.',
  challenge: 'Evaluate the same frozen methods under shifted topology, propagation, and sampling.',
};
function SplitDistribution() {
  return <figure className="doc-figure"><figcaption>V4 split distribution · {n(data.totals.incidents)} incidents</figcaption>
    <div className="doc-splits" aria-hidden="true">{data.splits.map((split) => <span key={split.name} style={{ flex: split.incidents }}/>)}</div>
    <Table caption="Cohorts are assigned whole, with 20 variants per family" headings={['Split', 'Family configurations', 'Incidents', 'Purpose']}
      rows={data.splits.map((split) => [splitLabels[split.name], n(split.families), n(split.incidents), splitPurpose[split.name]])}/>
  </figure>;
}

const metricRules = {
  'Top-1': 'Number of cases with a true cause ranked first divided by listed-cause cases.',
  'Top-3': 'Number of cases with a true cause among the first three divided by listed-cause cases.',
  MRR: 'Mean of 1 divided by the best true candidate rank, with zero when no true candidate is ranked.',
  'Selective accuracy': 'Correct supported decisions divided by accepted cases. Accepted omitted and censored cases count as errors.',
  Coverage: 'Accepted cases divided by all cases.',
  'Omitted-cause rejection': 'Withheld decisions divided by all deliberately omitted-cause cases.',
  'Known-cause rejection': 'Withheld decisions divided by observable listed-cause cases.',
  'Known-cause rejection including censored cases': 'Withheld decisions divided by all listed-cause cases.',
  'Attribution precision': 'Correct unique direct support citations divided by all emitted accepted support citations.',
  'Attribution recall': 'Correct citations divided by all expected eligible citations, including missed citations on withheld decisions.',
  'False recovery verification': 'Verified passes among true non-pass outcomes divided by all true non-pass outcomes.',
  'Brier score': 'Mean squared error between predicted correctness and the observed binary outcome.',
  'ECE (selected logistic)': 'Average absolute gap between predicted and observed correctness across ten equal-width bins, weighted by bin size.',
  'Recovery macro-F1': 'Mean of four class F1 scores, with each F1 the harmonic mean of precision and recall.',
  'Recovery F1 at 25% missing': 'Compute the same macro-F1 on observations after independent random dropout.',
  'Recovery F1 at 50% missing': 'Compute the same macro-F1 on observations after independent random dropout.',
  'Recovery F1 at ±420 s': 'Compute the same macro-F1 after reported event-time perturbation.',
  'Duplicate invariance': 'Unchanged outcomes divided by perturbed cases. The outcome combines leading candidate, acceptance and recovery class.',
  'Order invariance': 'Unchanged outcomes divided by cases with reordered evidence, using the same three-part comparison.',
  'Ranking p95': 'Nearest-rank 95th percentile over the repeated ranking timings.',
  'Graph construction p95': 'Nearest-rank 95th percentile over repeated graph construction timings.',
  'HTTP intelligence p95': 'Nearest-rank 95th percentile over repeated HTTP calls that include MongoDB work.',
  'Graph heap growth p95': 'Nearest-rank 95th percentile of measured positive heap deltas.',
  'Top-1 difference versus PR #5': 'Subtract PR #5 Top-1 from revised Top-1 on identical cases.',
  'Top-1 difference versus learned baseline': 'Subtract learned baseline Top-1 from revised Top-1 on identical cases.',
  'Handoff citation validity': 'A grounded citation refers to evidence present in the investigation.',
};
const fixed = (label) => /MRR|F1|ECE|Brier/.test(label);
const format = (row, value) => row.unit ? value.toFixed(2) + ' ' + row.unit : fixed(row.label) ? value.toFixed(4) : percent(value);
function population(row) {
  if (row.workload) return n(row.workload) + ' observations per run';
  if (row.interval) return 'Paired challenge listed-cause cases · 95% interval ' + (row.interval.low * 100).toFixed(2) + ' to ' + (row.interval.high * 100).toFixed(2) + ' pp';
  if (row.unmeasured) return 'No v4 value published';
  if (/F1 at/.test(row.label)) return n(data.panel) + '-incident fixed challenge panel · four outcomes';
  if (row.label === 'Recovery macro-F1') return n(data.challenge) + ' challenge cases · four outcomes';
  if (row.label === 'MRR') return n(row.den) + ' listed-cause incidents';
  return row.num == null ? n(row.den) + ' challenge incidents' : n(row.num) + ' / ' + n(row.den);
}
function MetricReference() {
  return <Table caption="V4 metric handbook · results and goals from the validated projection"
    headings={['Measure and interpretation', 'Calculation', 'Population', 'Measured', 'Target and outcome']}
    rows={[...data.matrix, ...data.extra].map((row) => [<>{row.label}<br/><small>{explanations[row.label]}</small></>,
      metricRules[row.label], population(row), row.unmeasured ? 'Unmeasured' : format(row, row.value),
      row.unmeasured ? 'Unmeasured' : row.threshold == null ? 'No target' : row.comparison + format(row, row.threshold) + ' · ' + (row.met ? 'Met' : 'Missed')])}/>;
}

export const evaluation = [
  {
    title: 'Benchmark methodology', slug: 'benchmark-methodology',
    summary: 'Frozen synthetic inputs make comparisons repeatable. Candidate rank, acceptance, explanation quality and recovery are measured separately, with controls for leakage and distribution shift.',
    sections: [
      section('research-timeline', 'How the evaluation evolved', <><Generations/><p>A newer version represents a different task mix. Compare engines only when inputs, labels, and decision rules for evaluation are shared. V4 includes a frozen PR #5 implementation and other comparators on the same observations.</p></>),
      section('v4-splits', 'Put related scenarios in the same fold', <><SplitDistribution/><p>Family configurations describe graph, fault, intervention and observation patterns. Whole cohorts are assigned using a fixed seed, and the challenge uses distinct topology, propagation and telemetry implementations. The manifest stores per-fold content digests for inputs, labels, and hidden measurements. The evaluation lock checks scorer sources and the chosen policy before scoring.</p></>),
      section('evaluation-flow', 'Keep expected outcomes out of predictions', <><Flow title="Frozen v4 evaluation pipeline" steps={[
        ['Generate cases', 'Simulate scoped observations, action metadata, candidates, fault placement, recovery, and separately recorded ground truth.'],
        ['Build predictor input', 'Project observable evidence and candidates. Exclude labels, family metadata, hidden measurements, and recovery-only data from diagnosis.'],
        ['Predict', 'Run each ranker on the same projected incident. For acquisition, reveal a hidden reading only after it is selected.'],
        ['Join labels', 'Compare the ordered and accepted predictions with expected causes and recovery classes only in the scorer.'],
        ['Report', 'Output denominators, baselines, ablations, stress results, and family-level uncertainty. Preserve failed targets.'],
      ]}/><p>Use development to build methods, validation to select options, and calibration to fit the selected probability mapping. Held-out data is for reporting. Candidate-order and evidence-order permutations, metadata-only and structural baselines, label permutation, and duplicate audits probe shortcuts. Exact duplicate detection does not establish independence of related simulated patterns.</p><p><DocLink to="incident-intelligence-evaluation">Interpret the v4 results</DocLink> · <DocLink to="reproduction-instructions">Run the integrity checks</DocLink></p><Sources paths={['benchmark/v4/protocol.md', 'benchmark/v4/manifest.json', 'benchmark/v4/score.js', 'benchmark/v4/seal.js', 'server/test/benchmark-integrity.test.js']}/></>),
    ],
  },
  {
    title: 'Synthetic benchmark', slug: 'synthetic-benchmark',
    summary: 'V1 tested the initial evidence-driven ranking and recovery assessment on controlled, fixed-size scenarios. Its clean result exposed how much a structured synthetic setup can simplify the task.',
    sections: [
      section('design', 'V1 design and held-out split', <><p>V1 contains 240 cases across 48 families. Five variants per family change evidence ambiguity, service context, clocks, or recovery state. The frozen split reserves 60 development cases from 12 families and {v1.cases} held-out synthetic scenarios from {v1.families} families. Every case contains five competing candidates.</p>
        <Flow title="V1 comparison" steps={[
          ['Freeze inputs', 'Version the JSONL investigations, separate labels, and the protocol with content digests.'],
          ['Rank candidates', 'Compare the checkpoint, the revised engine, and temporal, keyword and evidence-weighted baselines.'],
          ['Stress data', 'Remove or duplicate observations, shift timestamps and add unrelated context without changing the fixture labels.'],
        ]}/></>),
      section('results', 'Read the historical result', <><Table caption="Archived v1 held-out results" headings={['Measure', 'Result']} rows={[
        ['Top-1 on assessable causes', '155/155'],
        ['Accepted decisions', '154/180'],
        ['Insufficient-evidence cases withheld', '25/25'],
        ['Recovery macro-F1', v1.metrics.recoveryF1.value.toFixed(3)],
        ['False verifications', v1.metrics.falseVerification.numerator + '/' + v1.metrics.falseVerification.denominator],
        ['Strongest historical baseline', percent(v1.strongestBaselineTop1)],
      ]}/><p>Removing observations reduced Top-1 to {percent(v1.missingTop1)}. Timestamp jitter reduced recovery macro-F1 to {v1.jitterRecoveryF1.toFixed(3)}. The later audit reproduced the clean result, but a shortcut using scope-matched linked logs and traces alone scored 128/155. Removing analyst links yielded no recommendations. This is a controlled benchmark with informative annotations.</p><Sources paths={['docs/evaluation.md', 'docs/overnight/v1-audit.md', 'benchmark/v1/protocol.md', 'benchmark/results/heldout/tables.md']}/></>),
    ],
  },
  {
    title: 'Historical v2 evaluation', slug: 'historical-v2',
    summary: 'V2 varied fault, dependency, and sampling mechanisms and added a separately implemented challenge generator. It also began testing whether the previous results survived a change of evidence grammar.',
    sections: [
      section('split-and-comparison', 'Compare under sensor and topology shift', <><p>V2 generated 5,000 primary incidents across 100 families and 1,000 challenge incidents across 50 separate families. The primary split is 1,000 development, 1,000 validation, and 3,000 final. Candidate sets range from five to twenty and are assembled before selecting a primary fault.</p>
        <Table caption="Archived v2 paired comparison" headings={['Measure', '3,000-case primary final', '1,000-case challenge']} rows={[
          ['Revised Top-1', '82.44% · 2,179/2,643', '77.67% · 699/900'],
          ['Previous-engine Top-1', '65.87%', '44.44%'],
          ['Selective accuracy', '96.06%', '75.37%'],
          ['Coverage', '68.50%', '88.10%'],
          ['False recovery verification', '0/1,650', '0/600'],
        ]}/></>),
      section('stress-and-similarity', 'Inspect the conditions the score depends on', <><Flow title="V2 stress workflow" steps={[
        ['Keep a case fixed', 'Share the original incident IDs and labels across perturbations.'],
        ['Perturb observations', 'Vary missingness, repeated evidence, clock jitter, misleading links, candidate additions, and dependency corruption.'],
        ['Compare by fold', 'Measure change against the clean run and use paired family bootstrap intervals for model comparisons.'],
      ]}/><p>Challenge Top-1, Top-3, selective accuracy and 25%-dropout recovery F1 missed their targets. A similarity audit found high overlap in the primary evidence grammar. The challenge used independently written topology and sampling, although some annotations still contained simulated cause links. These are reasons to interpret the paired score within its generator.</p><Sources paths={['docs/overnight/report.md', 'benchmark/overnight/protocol.md', 'benchmark/overnight/results/tables.md']}/></>),
    ],
  },
  {
    title: 'Open-set evaluation', slug: 'open-set-evaluation',
    summary: 'V3 explicitly evaluated withholding when the true mechanism was absent, sparse recovery, and which additional observations an acquisition policy should request.',
    sections: [
      section('research-split', 'V3 scale and challenge', <><p>V3 generated {n(v3.total)} synthetic incidents from {n(v3.families)} declared families. Development, validation and calibration held 10,000, 7,500 and 7,500 incidents. Primary final held {n(v3.finalCases)}, and the shifted challenge held {n(v3.challengeCases)}.</p>
        <Table caption="Archived v3 shifted challenge" headings={['Measure', 'Result']} rows={[
          ['Top-1', fraction(v3.top1)], ['Accuracy when answering', fraction(v3.selective)], ['Coverage', fraction(v3.coverage)],
          ['Omitted-cause rejection', fraction(v3.absentRecall)], ['PR #4 omitted-cause rejection on the same challenge', fraction(v3.priorAbsentRecall)],
          ['Recovery macro-F1 at 25% missingness', v3.missingRecovery.value.toFixed(3)], ['Expected calibration error', v3.calibrationEce.toFixed(4)],
        ]}/></>),
      section('open-set-audit', 'Reject omitted causes without hiding trade-offs', <><p>V3 reached its omitted-cause rejection target but missed the selective accuracy and coverage targets. A synthetic scope-matched signal count was close to the full engine on one challenge panel. Similarity checks found 174 of 300 final families at a feature similarity of at least 0.90 to an earlier split. These findings motivated stronger split controls in v4.</p><p>The 27.70% known-cause rejection rate uses 1,921 abstentions among 6,935 observable listed-cause cases. Including censored listed-cause cases gives 3,030 among 8,259, or 36.69%. Both populations matter when discussing abstention.</p><Sources paths={['docs/open-set/report.md', 'docs/incident-intelligence-v4/v3-denominators.md', 'benchmark/v3/protocol.md', 'benchmark/v3/results/targets.md']}/></>),
    ],
  },
  {
    title: 'Incident intelligence evaluation', slug: 'incident-intelligence-evaluation',
    summary: 'V4 generated 100,000 synthetic incidents from 5,000 scenario family configurations. Read the paired results, the target matrix and its limits before transferring any conclusion to another environment.',
    sections: [
      section('challenge-results', 'Challenge results and paired baselines', <><p>FixRelay answered with { (data.matrix.find(({ label }) => label === 'Selective accuracy').value * 100).toFixed(1) }% accuracy at its configured acceptance threshold. On this challenge it was stronger than the archived PR #5 ranker and weaker than the learned baseline at Top-1.</p>
        <Table caption="Same v4 candidate pools and evidence for each comparator" headings={['Ranker', 'Top-1', 'Top-3']} rows={data.methods.map(({ label, top1, top3 }) => [label, fraction(top1), percent(top3.value)])}/>
        <ResearchChart title="Accuracy at selected coverage" summary="Offline calibrated ordering · next attainable tie group" axis="%" animate={false}
          rows={data.risk.map((point) => ({ ...point, label: Math.round(point.requested * 100) + '%' }))} series={[{ key: 'accuracy', label: 'Accuracy' }, { key: 'coverage', label: 'Coverage' }]}/>
        <p>The paired Top-1 improvement over PR #5 was +36.20 percentage points, with a 95% family-bootstrap interval of +35.29 to +37.02. The learned comparator scored 1.84 points better than revised FixRelay. The 250 bootstrap draws sample families within categories and quantify variation under this simulator.</p></>),
      section('metric-reference', 'Metric handbook and targets', <><MetricReference/><p>Five of fifteen point targets were met. At 50% random observation loss the recovery macro-F1 target was missed. The fixed stress panel gave more favorable results than a separate 400-case exploratory panel, which drew a random variation index per family and gave different estimates.</p></>),
      section('ablations-and-external', 'Ablations, probability checks and external telemetry', <><p>On the fixed challenge panel, removing contradiction handling raised Top-1 but reduced omitted-cause rejection. Graph-weighted ranking performed worse than graph-free ranking there, and removing explicit rejection sharply reduced omitted-cause recall. These changes apply to the panel where they were measured.</p><p>Validation selected logistic calibration before final reporting. Its challenge Brier score was 0.1005 and ECE was 0.0654. Isotonic achieved lower challenge ECE retrospectively, but no alternative was selected using challenge results. The operational workspace displays heuristic evidence points.</p><p>Nine eligible metric-only RCAEval fault injections were evaluated. Both engines accepted zero diagnoses, so selective accuracy is undefined. A relative-change metric-only baseline ranked the known service first in 2/9 cases. This cohort and the synthetic benchmark answer different questions.</p><p><a href="#benchmarks">Open the benchmark dashboard</a> · <DocLink to="limitations">Read the study limitations</DocLink></p><Sources paths={['docs/incident-intelligence-v4/report.md', 'benchmark/v4/results/targets.md', 'benchmark/v4/results/external.json', 'benchmark/v4/protocol.md']}/></>),
    ],
  },
  {
    title: 'Limitations', slug: 'limitations',
    summary: 'FixRelay structures investigation work and exposes the evidence behind a recommendation. Its decisions are bounded by the quality of recorded observations and the scope of the evaluation.',
    sections: [
      section('operational-limits', 'Operational and deployment boundaries', <><Table caption="Where to apply independent judgement" headings={['Boundary', 'Practical implication']} rows={[
        ['Data collection', 'Investigators supply observations. The app does not automatically connect to incident telemetry or take a remediation action.'],
        ['Causal diagnosis', 'An absent candidate or an unavailable diagnostic may make a confident-looking candidate wrong. Inspect scope, contradictory evidence, and chronology.'],
        ['Recovery', 'Incomplete windows can produce inconclusive even if the service recovered. A threshold pass by itself is not statistical verification.'],
        ['Deployment', 'There is no application authentication or tenant isolation. Use a trusted environment and validate any production hosting requirements independently.'],
        ['GitHub', 'Verification depends on a public upstream response. Rate limits, network failures, absent files and truncated patches are ordinary outcomes.'],
      ]}/></>),
      section('research-limits', 'Interpret the research within its population', <><p>Synthetic families can share generation code or evidence grammar. Label separation and held-out cohorts reduce leakage they can identify. They do not demonstrate that a generator covers real incident distributions. A clean duplicate audit and a family bootstrap are different forms of evidence, neither equivalent to independent production replication.</p><p>Ranking a known listed cause, choosing to answer, attributing useful evidence, and verifying recovery have separate denominators. Zero observed false verified passes does not imply zero operational risk. The external check is restricted to nine metric-only injected faults and yielded no accepted diagnoses.</p><p><DocLink to="benchmark-methodology">Review the protocol</DocLink> · <DocLink to="incident-intelligence-evaluation">Review the failed targets</DocLink></p><Sources paths={['README.md', 'docs/evaluation.md', 'docs/incident-intelligence-v4/report.md', 'benchmark/v4/results/external.json']}/></>),
    ],
  },
  {
    title: 'Reproduction instructions', slug: 'reproduction-instructions',
    summary: 'Verify the frozen artifacts first. Use bounded development runs for changes to tooling and reproduce full evaluations only when you need their experimental outputs.',
    sections: [
      section('integrity-first', 'Check inputs and sealed settings', <><CodeBlock label="Copy integrity commands">{'node benchmark/v3/integrity.js verify\nnode benchmark/v4/integrity.js verify\nnode benchmark/v4/prior-audit.js'}</CodeBlock>
        <p>Install the repository dependencies with <code>npm ci</code> first. The preserved v1 digests are verified in the benchmark tests. The v3 and v4 integrity commands verify frozen split digests. The v4 prior audit also replays the relevant v3 measurement and writes an audit report. Text hashing normalizes historical LF and CRLF checkouts without changing the original checksums.</p></>),
      section('run-versions', 'Run versioned evaluators', <><Table caption="Commands from the root" headings={['Version', 'Suggested baseline command', 'Full-run guidance']} rows={[
        ['V1', <code>npm run benchmark -- dev test-results/v1-dev</code>, 'Use heldout with a separate destination for archived-case reproduction.'],
        ['V2', <code>npm run benchmark:v2 -- development test-results/v2-dev</code>, 'Run final and challenge only when needed. The second argument sets the output destination.'],
        ['V3', <code>npm run benchmark:v3 -- development batch 0 48</code>, 'Use final and challenge for complete results. Batch output goes to the versioned results directory.'],
        ['V4', <code>npm run benchmark:v4 -- development batch 0 64</code>, 'The runner checks the evaluation seal. Full final and challenge runs write results under benchmark/v4/results.'],
      ]}/><CodeBlock label="Copy V4 run commands">{'npm run benchmark:v4 -- development batch 0 64\nnpm run benchmark:v4 -- final\nnpm run benchmark:v4 -- challenge'}</CodeBlock>
        <Note title="Protect archived outputs">Use a disposable checkout for v3 or v4 reproductions that write into versioned result directories. Operational docs and small smoke tests do not require regenerating the historical results.</Note></>),
      section('interpret-outputs', 'Record what a reproduction measures', <><p>Report the exact split, evaluated method, numerator and denominator. When timing, record observation count, runtime, hardware, warm-up, and whether the measurement includes HTTP or MongoDB. End-to-end performance and pure ranking latency are different workloads.</p><p>Only external data replays require local copies of the separately published inputs. The existing RCAEval report describes its bounded input and selection. API performance tests require an isolated MongoDB database.</p><Sources paths={['benchmark/v4/run.js', 'benchmark/v4/integrity.js', 'benchmark/v4/seal.js', 'docs/incident-intelligence-v4/report.md', 'docs/open-set/report.md']}/></>),
    ],
  },
];
