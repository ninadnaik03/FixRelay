import React, { useId, useState } from 'react';
import examples from 'virtual:fixrelay-docs';
import { Choices, CodeBlock, DocLink, Flow, Note, Sources, Table, section } from './blocks.jsx';

const clock = (iso) => iso.slice(11, 16) + ' UTC';
const recoveryCases = ['Pass', 'Fail', 'Partial', 'Inconclusive'];

function RecoveryLab() {
  const [selected, select] = useState(0);
  const description = useId();
  const { samples, outcome } = examples.recovery[selected];
  const metric = outcome.metrics[0];
  const windows = Object.entries(examples.phaseRecord.windowBounds);
  const start = Date.parse(windows[0][1][0]);
  const end = Date.parse(windows.at(-1)[1][1]);
  const x = (time) => 54 + 530 * (Date.parse(time) - start) / (end - start);
  const y = (value) => 188 - 156 * value / 700;
  const fix = x(examples.phaseRecord.fixTime);
  return <div className="doc-example">
    <Choices label="Recovery scenario" options={recoveryCases} selected={selected} onChange={select}/>
    <figure className="doc-figure">
      <figcaption>Checkout rollback · observed p95 latency in milliseconds</figcaption>
      <svg className="doc-window-chart" viewBox="0 0 600 214" role="img" aria-labelledby={description}>
        <title id={description}>Baseline, degraded and post-fix measurements. Threshold {examples.threshold} milliseconds. Assessment {outcome.classification}. A table of exact samples follows.</title>
        {windows.map(([name,[from,to]], i) => <rect key={name} x={x(from)} y="30" width={x(to)-x(from)} height="158" fill={i === 1 ? 'var(--peach)' : 'var(--secondary)'} opacity={i === 1 ? '.12' : '.05'}/>)}
        {[0,250,500,700].map((v) => <g key={v}><line x1="54" x2="584" y1={y(v)} y2={y(v)} className={v === examples.threshold ? 'doc-chart-boundary' : undefined}/>
          <text x="48" y={y(v) + 4} textAnchor="end" fontSize="12">{v}</text></g>)}
        <line className="doc-chart-boundary" x1={fix} x2={fix} y1="27" y2="188"/><text x={fix} y="17" textAnchor="middle" fontSize="13">Rollback</text>
        {windows.map(([name,[from,to]]) => <g key={name}><text x={(x(from)+x(to))/2} y="206" textAnchor="middle" fontSize="13">{name === 'post' ? 'post-fix' : name}</text>
          {samples.filter((e) => e.window === name).map((e) => <g key={e.id}>
            {e.uncertainty > 0 && <line x1={x(e.time) - 530 * e.uncertainty / (end - start)} x2={x(e.time) + 530 * e.uncertainty / (end - start)} y1={y(e.value)} y2={y(e.value)}/>}
            <circle cx={x(e.time)} cy={y(e.value)} r={e.uncertainty > 0 ? 6 : 3.5} className={e.uncertainty > 0 ? 'doc-sample-uncertain' : undefined}/>
          </g>)}</g>)}
      </svg>
      <small>Dashed horizontal line shows the 250 ms threshold. The ring marks a reading with ±15 seconds of clock uncertainty. Empty intervals contain no imputed readings.</small>
    </figure>
    <p role="status"><strong>{outcome.classification}</strong> · {metric.reason}</p>
    <p>Verified recovery: {outcome.verified ? 'yes' : 'no'}. {metric.counts && [metric.counts.baseline, metric.counts.degraded, metric.counts.after].join(' / ') + ' usable baseline, degraded, and post-fix readings.'}</p>
    <details className="doc-transcript"><summary>Read the input samples</summary><Table caption="Cited observations used in this example" headings={['Observation', 'Time', 'Window', 'Latency', 'Clock uncertainty']}
      rows={samples.map((e) => [e.id, clock(e.time), e.window, e.value + ' ms', e.uncertainty / 1000 + ' s'])}/></details>
  </div>;
}

function ReplayLab() {
  const [step, select] = useState(0);
  const [hideTrace, setHideTrace] = useState(false);
  const snapshot = examples.replay[step];
  const removed = hideTrace && snapshot.evidence.some((e) => e.id === 'T1');
  const ranking = removed ? snapshot.withoutTrace : snapshot.ranking;
  const visible = snapshot.evidence.filter(({ id }) => !removed || id !== 'T1');
  return <div className="doc-example">
    <Choices label="Replay timestamp" options={examples.replay.map(({ time }) => clock(time))} selected={step} onChange={select}/>
    <label className="doc-toggle"><input type="checkbox" checked={hideTrace} onChange={(event) => setHideTrace(event.target.checked)}/> Temporarily exclude trace T1</label>
    <p role="status"><strong>{ranking.abstain ? 'Diagnosis withheld' : ranking.ranked[0].text}</strong> · {ranking.reason}</p>
    <p><strong>Recovery {snapshot.recovery.classification}.</strong> {snapshot.recovery.reason}</p>
    <Table caption="Replay visibility" headings={['State', 'Evidence IDs']} rows={[
      ['Available at this cutoff', visible.map(({ id }) => id).join(', ') || 'None'],
      ['Arrives later', snapshot.future.join(', ') || 'None'],
      ['Temporarily excluded', removed ? 'T1' : 'None'],
    ]}/>
    <details className="doc-transcript"><summary>Compare evidence points</summary><Table caption="Ranked candidates at the selected timestamp" headings={['Hypothesis', 'Evidence points']}
      rows={ranking.ranked.map(({ text, score }) => [text, score.toFixed(2)])}/></details>
  </div>;
}

export const operations = [
  {
    title: 'GitHub verification', slug: 'github-verification',
    summary: 'Check a user-supplied repository and SHA against GitHub’s public commit API, then use the verified file list as one input to the investigation.',
    sections: [
      section('verification-path', 'Verification sequence', <><Flow title="Verify a commit from Code changes" steps={[
        ['Enter the reference', 'Provide the repository owner, repository name and full 40-character hex SHA. Branch names, abbreviated SHAs and arbitrary hosts are outside the supported format.'],
        ['Validate the request', 'The deployment endpoint locates the investigation and validates the input. Owner and repository are limited to alphanumerics, underscores, dots, and dashes.'],
        ['Request GitHub', 'The server calls the fixed public api.github.com commit endpoint with a five-second timeout. The code uses no GitHub authorization token.'],
        ['Match and bound', 'Read at most 2 MiB from the response. Mark verified only if the returned SHA equals the requested SHA, case-insensitively.'],
        ['Persist the check', 'Store the input, verification status, checked time and bounded metadata on the investigation.'],
      ]}/><p>Enter the SHA you can tie to your deployment record. A verified result checks commit identity and changed-file metadata. Determine whether it was actually deployed and whether a file explains the observed symptom from separate evidence.</p></>),
      section('verification-metadata', 'Inspect returned metadata and failures', <><Table caption="Commit verification outcomes" headings={['Status', 'Meaning or review step']} rows={[
        ['verified', 'SHA matched. The response can include a commit URL, message, commit time, files, change counts and patch availability.'],
        ['unverified', 'GitHub did not return a matching SHA. The server does not trust the changed files in this response.'],
        ['not_found', 'GitHub returned 404. Check the repository, SHA, and whether it is publicly accessible.'],
        ['rate_limited', 'GitHub returned 429, or returned 403 with zero remaining requests. Check again after the upstream limit clears.'],
        ['upstream_error', 'Another non-success HTTP status. The stored check includes the upstream status.'],
        ['response_too_large', 'The response exceeded the bound. No verified file list was stored.'],
        ['network_error', 'The request timed out, failed, or could not be parsed. Inspect connectivity before retrying.'],
      ]}/><p>The commit message and filenames are limited to 300 characters. At most 30 changed files are stored, with up to 2,000 characters of patch per file and flags for unavailable or truncated patches. A binary or omitted patch can be unavailable even when the commit is verified.</p></>),
      section('fixture-examples', 'Examples without a network request', <><p>The example uses a synthetic repository and SHA to exercise the same matching logic as the service. It does not represent a real GitHub commit.</p>
        <CodeBlock label="Copy valid reference fixture">{JSON.stringify(examples.api.requests.deployment, null, 2)}</CodeBlock>
        <Table caption="Safe commit fixtures" headings={['Fixture', 'Actual result']} rows={[
          ['Valid shape with matching simulated GitHub response', examples.commit.status + ' · ' + examples.commit.files[0].filename],
          ['Valid shape with a different returned SHA', examples.rejectedCommit.status],
          ['Short SHA r42', '400 VALIDATION_ERROR. Supply a 40-character hexadecimal commit SHA.'],
        ]}/><Sources paths={['server/src/services/github.js', 'server/src/schemas.js', 'server/test/github.test.js']}/></>),
    ],
  },
  {
    title: 'Code0 handoff', slug: 'codezero-handoff',
    summary: 'The Code0 handoff is an exported investigation brief. It carries the original observations, candidate explanations and verification conditions to the engineer who will investigate the repair.',
    sections: [
      section('handoff-flow', 'Prepare and export a handoff', <><Flow title="Manual Code0 handoff workflow" steps={[
        ['Review evidence', 'Check the observations, citations, competing candidates and missing information in the workspace.'],
        ['Read code checks', 'Verify which commit and files the public GitHub response confirmed. Check the relevance of each file separately.'],
        ['Generate the brief', 'The handoff route combines the current ranking, any recommendations, and the aggregate recovery assessment.'],
        ['Transfer manually', 'Use Copy prompt or Export Markdown in Code changes. Review before pasting into Code0 or another engineering tool.'],
      ]}/><p>Both export formats come from the same investigation handoff logic. The browser copies the prompt or downloads Markdown. The brief suggests investigation and repair steps. It does not send a request to Code0 or execute a repair.</p></>),
      section('field-origins', 'Where the important fields come from', <><Table caption="From investigation record to Markdown" headings={['Handoff field', 'Origin and interpretation']} rows={[
        ['Observed facts and citations', 'Stored evidence entries with ID, type, source, time, provenance and payload. Preserve the cited IDs.'],
        ['Unverified hypotheses and priorities', 'Investigator-supplied candidates and scores from the active diagnosis. If the reasoner abstains, the brief states why and can include next observations.'],
        ['Verified code references', 'Stored GitHub check status. File details are presented only for verified commits.'],
        ['Conflicts and missing information', 'Comparable metric disagreements and coverage gaps.'],
        ['Proposed repair and regression tests', 'Fixed category-specific guidance when the category is recognized and the diagnosis is supported. General guidance otherwise.'],
        ['Recovery and rollback', 'Saved measures, current aggregate result, cited samples, stable-window requirement, and an instruction to pause a rollout on threshold breach or telemetry loss.'],
      ]}/><details className="doc-transcript" open><summary>Read the actual generated synthetic handoff</summary><CodeBlock label="Copy synthetic handoff">{examples.handoff.prompt}</CodeBlock></details>
      <p>Use the <a href="#/code0-usage">Code0 Usage journal</a> for Ninad’s development experience with the extension.</p><Sources paths={['server/src/domain/handoff.js', 'server/src/routes/investigations.js', 'client/src/WorkspaceSections.jsx', 'server/test/persistence.test.js']}/></>),
    ],
  },
  {
    title: 'Recovery verification', slug: 'recovery-verification',
    summary: 'A rollback can precede improvement without proving sustained recovery. FixRelay assesses comparable observations before and after the intervention, then distinguishes pass, fail, partial, and inconclusive outcomes.',
    sections: [
      section('interactive-windows', 'Inspect baseline, degraded, and post-fix windows', <><RecoveryLab/><p>The selected example displays the actual <code>aggregateRecovery</code> result on isolated, clock-aligned fixture data. Try the inconclusive case and compare the missing late samples with the passing trajectory.</p></>),
      section('assessment-rules', 'How a recovery assessment qualifies', <><ol>
        <li>Set the metric scope, unit, threshold and direction. For <code>below</code>, healthy readings are at or below the threshold. The <code>above</code> direction reverses the comparison.</li>
        <li>Use three distinct windows. Baseline ends before incident onset, degraded starts at or after onset and ends before the fix, and post-fix starts after the fix. Supply ISO boundaries and cited metric IDs for clock-aligned assessment.</li>
        <li>Use comparable finite values from the correct service, environment, metric, and unit. Prefer three distinct baseline times, three degraded times and four post-fix times for sparse verification.</li>
        <li>Correct event time by subtracting clock offset and expand to the full uncertainty interval. Tolerance expands named window bounds but cannot admit readings that cross the incident or fix boundary. In the deployed adaptive API path, the default and cap are 300 seconds.</li>
        <li>Check post-fix span, early and late coverage, and gaps. Confirm the healthy baseline and degraded period are sufficiently separated. Compare robust window medians and median absolute deviations, including the late post-fix readings.</li>
      </ol><Note title="A single healthy reading is insufficient">The engine needs a sustained interval before verifying a pass. Sparse adaptive evidence can establish a late relapse or sustained failure in some cases without meeting pass requirements.</Note></>),
      section('aggregate-and-legacy', 'Combine metrics and interpret uncertainty', <><Table caption="Aggregate result and reporting" headings={['State', 'When it applies']} rows={[
        ['Pass', 'All configured metric assessments pass. Verified is true only when each used a statistical window method.'],
        ['Fail', 'At least one metric failed without an inconclusive or mixed result taking precedence.'],
        ['Partial', 'Improvement without sustained recovery, a documented relapse, or a mixture of pass and fail across required metrics.'],
        ['Inconclusive', 'An assessment is absent, the evidence is incomplete, disallowed, contradictory or out of scope, or the sample does not establish a clear baseline and degradation.'],
      ]}/><p>Label-only statistical assessments require at least five distinct time observations per window and chronological separation. Legacy threshold entries can show before/after pass or fail from compatible cited observations. A legacy pass does not verify stable recovery. When adding explicit clock-aligned boundaries, use the documented <DocLink to="api-reference" anchor="recovery-endpoint">recovery API</DocLink>.</p><p>Stress tests intentionally remove samples or perturb timestamps. Recovery macro-F1 declines as the available evidence thins, even when withholding verification is the safe response.</p><Sources paths={['server/src/domain/aligned-recovery.js', 'server/src/domain/recovery.js', 'server/src/domain/event-time.js', 'server/test/intelligence-v4.test.js']}/></>),
    ],
  },
  {
    title: 'Replay', slug: 'replay',
    summary: 'Re-run the investigation as of a selected time, then try a temporary evidence exclusion without changing the stored investigation.',
    sections: [
      section('replay-lab', 'Reconstruct the checkout incident', <><ReplayLab/><p>At 11:18 UTC, trace T1’s event time has passed and the collector has ingested it, but it is not yet recorded in the investigation. At 11:19 UTC it becomes available and corroborates the deployment candidate. At 11:39 UTC the persisted recovery entry is available. Select the trace exclusion to see why access to the new observation matters.</p></>),
      section('availability', 'How replay prevents future information leakage', <><Flow title="Evidence availability and replay" steps={[
        ['Choose a cutoff', 'The workspace sends an ISO at value to the replay endpoint, or asks for the latest state.'],
        ['Compute availability', 'Each observation becomes available at the latest of its saved time, ingestion time, and the latest plausible corrected event time.'],
        ['Gate references', 'Hypotheses and assessments wait for their cited observations. Verified commits wait for their checked time. Legacy undated entries are conservatively placed at the end.'],
        ['Apply exclusion', 'Temporarily skip the selected observation and remove its links from the replay-only copy.'],
        ['Recalculate', 'Return checkpoint times, available evidence, ranking, assessment, recommendations and visible deployment checks.'],
      ]}/><p>Replay is a <code>GET</code> operation. The result describes what the current rules would conclude from the evidence available then. It is different from a historical log of what a past engine actually predicted. Edit an investigation only when you intend to persist a change.</p><Sources paths={['server/src/domain/replay.js', 'server/src/domain/event-time.js', 'client/src/Replay.jsx', 'server/test/overnight.test.js', 'browser/investigation.spec.js']}/></>),
    ],
  },
];
