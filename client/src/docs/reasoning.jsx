import React, { useState } from 'react';
import examples from 'virtual:fixrelay-docs';
import results from '../../../benchmark/v4/results/app-summary.json';
import { Choices, Connector, DocLink, Flow, Note, Sources, Table, section } from './blocks.jsx';

const points = (n) => n.toFixed(2);
const ratio = ({ num, den, value }) => (value * 100).toFixed(2) + '% · ' + num.toLocaleString('en-US') + '/' + den.toLocaleString('en-US');

function Ranking({ value }) {
  return <><p className="doc-outcome"><strong>{value.abstain ? 'Recommendation withheld' : 'Leading hypothesis: ' + value.ranked[0].text}</strong> · {value.reason}</p>
    <Table caption="Ordered candidates" headings={['Hypothesis', 'Evidence points', 'Cited contributions']} rows={value.ranked.map((candidate) =>
      [candidate.text, points(candidate.score), candidate.contributions.map((part) =>
        (part.points > 0 ? '+' : '') + points(part.points) + ' [' + part.evidenceIds.join(', ') + '] · ' + part.reason).join(' / ') || 'No comparable local evidence'])}/>
    {value.unknown?.evidenceIds.length > 0 && <p>Unrepresented diagnostic evidence: <code>{value.unknown.evidenceIds.join(', ')}</code>.</p>}</>;
}
function RankingLab() {
  const [index, select] = useState(1);
  return <div className="doc-example"><Choices label="Evidence and candidates" options={['Exclude trace T1', 'Include trace T1', 'Include the contrary normal observation', 'Remove the deployment candidate']}
    selected={index} onChange={select}/>
    <Ranking value={examples.states[index].ranking}/><small>Each result was calculated by the operational diagnosis wrapper and its selected policy.</small></div>;
}
function AcquisitionLab() {
  const [stage, setStage] = useState(0);
  const { ranking, actions } = examples.states[stage];
  return <div className="doc-example"><Choices label="Evidence collection state" options={['Before independent trace', 'After adding trace T1']} selected={stage} onChange={setStage}/>
    <Ranking value={ranking}/>
    {actions.length ? <Table caption="Manual recommendations from the production policy" headings={['Service', 'Measurement', 'Why']} rows={actions.map((r) => [r.service, r.recommendation, r.reason])}/>
      : <p>The trace is now available. The supported diagnosis closes this recommendation list.</p>}</div>;
}

const decisionGates = [
  ['Stronger evidence outside the list?', 'suspected_missing_cause', 'Unrepresented support is at least 1.05 and exceeds 0.63 × max(0.15, leading direct score).'],
  ['No candidate to evaluate?', 'unresolved', 'No candidate remains after checking for an unrepresented cause.'],
  ['Contradiction outweighs support?', 'contradictory_evidence', 'Opposing evidence is at least one point and direct support is below 1.12.'],
  ['Too little independent support?', 'insufficient_evidence', 'Direct support is below 1.12 or no independent positive origin is available.'],
  ['Are the candidates too close?', 'multiple_plausible', 'The lead over the next candidate is below 0.40.'],
];

function DecisionTree() {
  const [selected, select] = useState(0);
  return <figure className="doc-figure"><figcaption>Structured v4 decision tree</figcaption>
    <p>Start at the top. A yes stops at the outcome on that row. A no continues down.</p>
    <ol className="doc-decision">{decisionGates.map(([question, outcome], index) => <li key={outcome}>
      <button type="button" aria-pressed={selected === index} onClick={() => select(index)}>{question}</button>
      <span><Connector/><code>{outcome}</code></span>
    </li>)}</ol>
    <p className="doc-flow-detail" aria-live="polite">{decisionGates[selected][2]}</p>
    <p><strong>All answers no → <code>supported</code>.</strong> Every other outcome withholds the recommendation.</p>
    <details className="doc-transcript"><summary>Read all decision rules</summary><ol>{decisionGates.map(([question, outcome, detail]) => <li key={outcome}><strong>{question}</strong> {detail} → <code>{outcome}</code>.</li>)}</ol></details>
  </figure>;
}

export const reasoning = [
  {
    title: 'Reasoning methodology', slug: 'reasoning-methodology',
    summary: 'FixRelay ranks hypotheses supplied by an investigator, then decides whether the available evidence is strong enough to answer. Every nonzero cited contribution can be traced back to a stored observation.',
    sections: [
      section('reasoning-pipeline', 'From observations to ranked hypotheses', <><Flow title="Operational diagnosis pipeline" steps={[
        ['Select scope', 'Use the investigation environment. Exclude recovery-only observations from v4 diagnosis.'],
        ['Deduplicate', 'Canonicalize identical observations and collapse repeated observation identities. Keep distinct origins for corroboration.'],
        ['Build profiles', 'Group local diagnostic signals by service and normalized mechanism. Prefer explicit supported categories and fall back to a small lexical vocabulary.'],
        ['Combine evidence', 'Take the strongest support and strongest contradiction per origin. Multi-channel confirmation can add points.'],
        ['Order and decide', 'Rank candidates with contextual contributions, compare support and margin, and inspect unexplained profiles outside the candidate set.'],
        ['Explain', 'Return signed contributions, cited observation IDs, missing evidence, and the decision reason.'],
      ]}/><p>A candidate stores text, an optional category, scope, and supporting or contradicting IDs. In the structured v4 path, a local observation needs a usable time and a qualifying error or normal diagnostic. The profile key is service plus normalized category. Candidate annotations cannot substitute for direct scoped signals on that path.</p><p>The v4 mechanism vocabulary covers deployment, configuration, database, infrastructure, external, network, capacity, cache, queue, schema, and authentication. The compatibility aliases <code>deploy</code>, <code>config</code>, <code>upstream</code>, and <code>store</code> map to deployment, configuration, external, and infrastructure.</p><p>If there are no structured local observations, the operational wrapper falls back to the earlier open-set engine. That path can use linked evidence and older evidence shapes. Trace edges remain available in the graph view. The structured v4 runtime defaults to no graph ranking bonus. The offline experiments evaluate alternatives.</p></>),
      section('worked-scores', 'Worked scores · checkout release versus network failure', <><p>An explicit mechanism from a primary source contributes 1.60 points. A relay contributes 0.72 and an unmarked source 1.04. A lexical match applies a 0.81 factor, with shared support divided by the square root of the number of matched categories. Each profile uses the greatest contribution from each origin on either side.</p><p><strong>Profile score</strong> equals support + 0.24 × extra positive channels − 1.15 × contrary points − 0.22 × origins reporting both support and opposition. Extra channels means the number of distinct positive signal families beyond the first. A small temporal bonus of 0.22 can affect rank when a diagnostic definitely precedes the first degraded metric within 30 minutes. Source clock uncertainty must leave the events correctly ordered.</p>
        <Table caption="Synthetic local observations" headings={['Evidence', 'Signal and source', 'Role']} rows={[
          ['L1', 'Relay reports a deployment error', '+0.72 to Deployment regression'],
          ['L2', 'Relay reports a network error', '+0.72 to Network regression'],
          ['T1', 'An independent primary trace reports a deployment error', '+1.60 to Deployment regression and a second diagnostic channel'],
          ['N1, optional', 'A comparable primary local health reading reports normal behaviour', '−1.84 to Deployment regression'],
        ]}/><p>With T1, deployment receives 0.72 + 1.60 + 0.24 = 2.56 points versus 0.72 for network. Choose a variant to see how the actual ranking and decision change.</p><RankingLab/></>),
      section('interpretation', 'Interpret scores and citations', <><p>Rank uses the candidate score, then stable ID order for ties. The policy checks direct profile support, so a contextual bonus cannot supply missing local evidence by itself. Points are heuristic units. A total of 2.56 gives neither a probability nor a guarantee of the cause.</p><p>Shared alerts can masquerade as corroboration without good origin metadata. Weak local evidence and incomplete category coverage can lead to rejection or a wrong acceptance. Source and clock metadata improve traceability, but instrument trust is supplied by the record. The benchmark's logistic scoring metrics are offline only.</p><Sources paths={['server/src/domain/diagnosis-v4.js', 'server/src/domain/open-set.js', 'server/src/domain/observations.js', 'server/src/domain/graph.js', 'server/test/intelligence-v4.test.js', 'docs/algorithms.md']}/></>),
    ],
  },
  {
    title: 'Open-set diagnosis', slug: 'open-set-diagnosis',
    summary: 'A ranked list may omit the real mechanism. FixRelay can withhold a recommendation even when it can order the candidates, and it can surface diagnostic evidence outside the list.',
    sections: [
      section('decision-tree', 'Read the decision tree in rule order', <><DecisionTree/><p>Every outcome except <code>supported</code> sets <code>abstain: true</code>. The workspace can show evidence recommendations even when the list is empty. These are the deployed v4 policy thresholds. The earlier compatibility path has its own decision rules.</p></>),
      section('present-versus-omitted', 'Same observations, different candidate lists', <><div className="doc-comparison">
        <Note title="Case A · Cause represented">{examples.states[1].ranking.ranked[0].text} leads with {points(examples.states[1].ranking.ranked[0].score)} points and the engine answers.</Note>
        <Note title="Case B · Cause omitted">The network candidate remains at {points(examples.states[3].ranking.ranked[0].score)} points. Unrepresented support of {points(examples.states[3].ranking.unknown.strongestUnrepresentedScore)} triggers abstention.</Note>
      </div><p>Always selecting the highest-ranked candidate would treat the remaining network entry as an answer even though the strongest local diagnostics concern deployment. If the missing cause has no diagnostic signal at all, the engine may have no basis for detecting it.</p></>),
      section('risk-and-coverage', 'Understand what abstention buys', <><Table caption="Operating outcomes on the v4 synthetic challenge" headings={['Metric', 'Observed result', 'Denominator']} rows={[
        ['Selective accuracy', ratio(results.selective), 'Accepted diagnoses'],
        ['Coverage', ratio(results.coverage), 'All challenge cases'],
        ['Omitted-cause rejection', ratio(results.omitted), 'Cases whose true cause is absent from the candidate list'],
        ['Observable listed-cause rejection', '23.09% · 3,698/16,018', 'Observable cases with a true cause in the list'],
        ['All listed-cause rejection', '25.75% · 4,453/17,296', 'Listed-cause cases including censored evidence'],
      ]}/><p>Withholding weak answers can increase accuracy on accepted cases at the cost of coverage. Report both, so a model that answers very rarely cannot look reliable based on selective accuracy alone.</p><p><DocLink to="incident-intelligence-evaluation">Open the full v4 interpretation</DocLink> · <DocLink to="evidence-recommendations">Collect corroborating evidence</DocLink></p><Sources paths={['server/src/domain/intelligence-policy.json', 'server/src/domain/diagnosis-v4.js', 'server/test/open-set.test.js', 'benchmark/v4/protocol.md']}/></>),
    ],
  },
  {
    title: 'Evidence recommendations', slug: 'evidence-recommendations',
    summary: 'When FixRelay withholds a diagnosis it can suggest a small set of manual actions that may distinguish causes or explain a local signal outside the candidate list.',
    sections: [
      section('selection', 'How a recommendation is chosen', <><Flow title="Recommend, collect, and recalculate" steps={[
        ['Diagnosis withheld', 'Use the ranked hypotheses and unexplained diagnostic IDs already available to the system.'],
        ['Identify a gap', 'Prefer a fresh local source and give extra weight to services with unexplained observations or competing hypotheses.'],
        ['Rank actions', 'Consider source class, deployment or configuration match, and relative acquisition cost. Show up to three ranked operational actions.'],
        ['Collect manually', 'Retrieve the source from your own tooling and record provenance, service, environment, and time.'],
        ['Read the new decision', 'The next request recomputes diagnosis. Fresh evidence may support a cause, disconfirm it, or leave it unresolved.'],
      ]}/><p>Hand-coded mode priors and a cost discount rank local logs, traces, metrics, changes, and baseline checks. Candidate weights come from the top four hypotheses. The policy can recognize one more reading from a type it has already seen, so an independent channel can be more useful than another relay.</p></>),
      section('before-and-after', 'Collect an independent trace', <><AcquisitionLab/><p>The trace is one of the returned recommendations in this fixture. Use your tracing system, note what the trace actually reports, and submit it as an observation. FixRelay does not contact an external telemetry service for this action.</p></>),
      section('measured-limits', 'When simpler selection works better', <><p>In the archived v3 400-incident challenge panel at a budget of five, fixed priority correctly answered 249 cases versus 231 for the proposed v3 acquisition policy. In the v4 fixed challenge panel, the revised policy also trailed the PR #5 acquisition policy at budgets one through three. It reached 789 correct diagnoses at budget ten versus 775. Different policies can trade early resolution for later coverage.</p><p>These are simulations with relative acquisition costs. Use a recommendation as a next observation to review, not as a promised change in diagnosis.</p><Sources paths={['server/src/domain/acquisition-v4.js', 'server/src/domain/acquisition.js', 'server/src/domain/intelligence.js', 'docs/open-set/report.md', 'docs/incident-intelligence-v4/report.md']}/></>),
    ],
  },
];
