import React, { useState } from 'react';
import samples from 'virtual:fixrelay-docs';
import screenshot from '../../../docs/product-experience/workspace.png?url';
import { Choices, CodeBlock, DocLink, Flow, Note, Sources, Table, section } from './blocks.jsx';

function EvidenceExamples() {
  const [selected, select] = useState(0);
  const entry = samples.validation[selected];
  const verdicts = [
    'This is a comparable metric sample.',
    'The API rejects the observation before it can be saved.',
    'The JSON envelope is accepted. Recovery and numeric analysis require a finite number, so this string cannot support a measurement.',
    'Both envelopes are valid. The observation index groups identical samples before scoring. A relay with another source label does not add independent support.',
    'Both observations are retained. The conflict lists the two evidence IDs and names their metric and window.',
    'The record is accepted. This is a different metric scope. A diagnostic observation about another service can still be relevant to its own candidate.',
    'The record is accepted. Operational v4 diagnosis excludes observations outside the investigation environment.',
    'Provenance is a required field. Supply a traceable note or source reference.',
  ];
  return <div className="doc-example"><Choices label="Example observation" options={samples.validation.map(({ name }) => name)} selected={selected} onChange={select}/>
    <CodeBlock label="Copy observation example">{JSON.stringify(entry.row, null, 2)}</CodeBlock>
    <p><strong>{entry.errors.length ? 'Rejected by schema' : 'Accepted by schema'}.</strong> {verdicts[selected]}</p>
    {entry.errors.length ? <ul>{entry.errors.map((reason) => <li key={reason}>{reason}</li>)}</ul> :
      <p>{entry.accepted} valid {entry.accepted === 1 ? 'record' : 'records'} · {entry.distinct} distinct · {entry.conflicts.length} metric {entry.conflicts.length === 1 ? 'conflict' : 'conflicts'}</p>}
  </div>;
}

export const evidence = [
  {
    title: 'Investigation workflow', slug: 'investigation-workflow',
    summary: 'Follow a synthetic checkout latency investigation from first report to a verified recovery. The engineer records and validates the evidence. FixRelay derives the views that make the decision reviewable.',
    sections: [
      section('record-and-observe', '1. Define the incident and collect evidence', <><ol>
        <li>Open <a href="#/workspace">Workspace</a> and select <strong>New investigation</strong>. Use the affected service, such as checkout, the environment, and a summary of when latency rose and who observed it.</li>
        <li>Under <strong>Evidence</strong>, record the latency sample, deployment, and local error log. Use the actual source time, a stable metric name and unit, and provenance sufficient for another responder to retrieve the observation.</li>
        <li>Check coverage for missing metric, log, trace, or deploy categories. Inspect any conflicts before choosing which measurements to cite. A difference between measurements from separate windows can be the regression itself.</li>
      </ol><p><DocLink to="evidence-validation">See valid and invalid evidence examples</DocLink>.</p></>),
      section('diagnose-and-handoff', '2. Compare explanations and prepare the repair', <><ol>
        <li>Add deployment and network regressions as candidates, scoped to the affected service and environment. Link evidence IDs where you have a defensible relationship.</li>
        <li>Inspect the leading candidate, contradictory evidence, and the selected score explanation. In the example, a relayed signal leaves the diagnosis withheld. An independent trace later corroborates the deployment mechanism.</li>
        <li>Under <strong>Code changes</strong>, enter the public repository and full SHA if you have a commit reference. Inspect the verification status and changed-file list before using it to guide a fix.</li>
        <li>Export the handoff or copy the prompt. Review the suggested reproduction, test, recovery checks, and rollback conditions with the service owner.</li>
      </ol><Flow title="Decision checkpoints during checkout investigation" steps={[
        ['Observe', 'The metrics establish a symptom. Deployment proximity does not resolve the cause.'],
        ['Compare', 'A scoped trace is independently captured and changes the comparison between the deployment and network candidates.'],
        ['Verify code', 'A matching GitHub response supports the commit reference. Review file relevance separately.'],
        ['Prepare handoff', 'Use evidence IDs so the next engineer can check the proposed work against the original observations.'],
      ]}/></>),
      section('recovery-and-review', '3. Assess recovery and replay the decision', <><figure className="doc-figure"><figcaption>Checkout latency · isolated browser-test investigation</figcaption>
        <img src={screenshot} width="1440" height="1239" loading="lazy" alt="FixRelay checkout investigation with a recorded latency chart, rollback marker, deployment diagnosis and verified recovery timeline"/>
        <ol><li><strong>Summary strip.</strong> Read the measurement, peak, observation count, and actual recovery status.</li><li><strong>Diagnosis panel.</strong> Open a cited observation to inspect the original record.</li><li><strong>Timeline.</strong> Follow the rollback and verification, then use View replay to inspect earlier evidence.</li></ol>
      </figure><p>The chart shows the saved synthetic measurements. Choose a comparable before and after series, then provide a sustained baseline, degraded, and post-fix window for statistical verification. Use replay to confirm what was available before the trace arrived. Temporary exclusions re-run the analysis without deleting any observations.</p><p><DocLink to="recovery-verification">Set up a recovery assessment</DocLink> · <DocLink to="replay">Use the replay example</DocLink></p><Sources paths={['client/src/Workspace.jsx', 'client/src/WorkspaceSections.jsx', 'server/src/routes/investigations.js', 'browser/investigation.spec.js']}/></>),
    ],
  },
  {
    title: 'Evidence validation', slug: 'evidence-validation',
    summary: 'An observation needs source, time, provenance, service, environment, type and a JSON payload. Analysis then applies its own rules to decide which records can support a conclusion.',
    sections: [
      section('supported-types', 'Supported observation types', <><Table caption="Evidence envelope and analysis conventions" headings={['Type', 'Required information', 'Example payload', 'Analysis role']} rows={[
        ['Metric', 'Shared envelope with JSON object. For comparison, provide name, unit, window, and numeric value.', <code>{'{"name":"p95_latency","value":610,"unit":"ms","window":"degraded"}'}</code>, 'Compare matching observations. A finite baseline enables degradation findings.'],
        ['Log', 'Shared envelope. Use message, and structured local diagnostic fields when available.', <code>{'{"message":"Release retry loop","mode":"local","incidentSignal":"deployment","status":"error"}'}</code>, 'Provide direct instrument evidence or context. Diagnostic scoring uses the actual scope and origin.'],
        ['Trace', 'Shared envelope. Provide a nonempty peerService to create a trace-derived dependency edge.', <code>{'{"peerService":"inventory"}'}</code>, 'Connect caller to peer. A trace can also independently report a local failure.'],
        ['Deployment', 'Shared envelope. Record the release, rollout or rollback context in the payload.', <code>{'{"release":"r42"}'}</code>, 'Support chronological context. Commit verification uses a separate endpoint.'],
        ['Note', 'Shared envelope. Include a traceable explanation and provenance.', <code>{'{"message":"Waiting for post-fix telemetry"}'}</code>, 'Preserve human context without treating an unstructured assertion as a metric.'],
      ]}/><p><code>observedAt</code> is required in ISO datetime form. API clients may also provide <code>eventTime</code>, <code>ingestedAt</code>, <code>clockOffsetMs</code>, <code>clockUncertaintyMs</code>, and <code>observationKey</code>. Route-generated IDs identify stored records. Where supported, an observation key identifies the same logical measurement across relays.</p></>),
      section('from-record-to-evidence', 'From record to usable evidence', <><Flow title="Evidence validation and analysis" steps={[
        ['Find the investigation', 'The route resolves the parent document so every observation belongs to an existing investigation.'],
        ['Validate the envelope', 'Zod checks the type, ISO timestamps, nonempty metadata and payload object. Payload contents are intentionally open.'],
        ['Store the record', 'Assign an ID and addedAt, then append to the investigation. Supplied scope can differ from the investigation scope.'],
        ['Check analytical scope', 'Each consumer selects comparable observations. V4 selects the current environment and excludes recovery-only signals from diagnosis.'],
        ['Compare and group', 'Conflict detection flags incompatible comparable values. Scoring groups duplicates and shared origins instead of counting every copy.'],
      ]}/><p>The generic observation fingerprint uses type, service, environment, normalized observed time, and a recursively key-sorted payload. Source and provenance do not make identical samples distinct. V4 additionally filters repeated observation keys before building source profiles.</p><p>Metric conflicts require the same service, environment, metric name, unit, window, and observed instant, with two different finite numeric values. Separate times, units, or environments are different comparison populations.</p></>),
      section('worked-checks', 'Try the validation cases', <><EvidenceExamples/><Note title="Persistence and eligibility"><>Stored data can be useful context while failing the requirements for numeric recovery, dependency analysis, or diagnostic scoring. This demonstration evaluates local fixtures and writes nothing to the workspace.</></Note><Sources paths={['server/src/schemas.js', 'server/src/domain/observations.js', 'server/src/domain/conflicts.js', 'server/src/domain/event-time.js', 'server/test/domain.test.js', 'server/test/intelligence-v4.test.js']}/></>),
    ],
  },
];
