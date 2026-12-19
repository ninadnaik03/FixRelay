import React, { useState } from 'react';
import examples from 'virtual:fixrelay-docs';
import { Choices, CodeBlock, Note, Sources, Table, section } from './blocks.jsx';

const apiPath = '/investigations';
const resource = apiPath + '/:id';
const E = examples.api;
const notFound = '404 NOT_FOUND for an invalid or missing investigation ID.';
const validation = '400 VALIDATION_ERROR for an invalid body. The response includes validation details.';
const invalidReference = '400 INVALID_EVIDENCE_REFERENCE if a cited observation is outside the investigation.';
const writeConflict = '409 IDEMPOTENCY_CONFLICT for the same key with a different validated body.';
const append = 'Appends one persisted record and returns 201. A retry with the same Idempotency-Key and validated body returns 200 and Idempotency-Replayed: true.';
const endpoints = {
  health: ['GET', '/health', 'Check Express is responding.', 'None.', 'No body.', '200 status: ok. A read-only process health check.', 'No endpoint-specific error response.'],
  list: ['GET', apiPath, 'List investigations, newest updated first.', 'Optional service, environment and status query filters use exact matches.', 'No body.', '200 array of investigation documents. No writes.', 'No endpoint-specific error response.'],
  create: ['POST', apiPath, 'Create an investigation.', 'None.', 'Required title (1–160), service and environment (1–100), trimmed. Optional summary (up to 5,000), status open, monitoring or resolved, and synthetic boolean. Defaults are open and false.', '201 persisted investigation with empty arrays and generated MongoDB ID. This endpoint does not use append idempotency.', validation],
  read: ['GET', resource, 'Read a stored investigation.', ':id is the MongoDB investigation ID.', 'No body.', '200 stored investigation, including append arrays and timestamps. No writes.', notFound],
  edit: ['PATCH', resource, 'Update investigation metadata.', ':id is the MongoDB investigation ID.', 'Accepts optional create-schema fields with the same constraints. This updates metadata rather than replacing evidence arrays.', '200 updated persisted investigation. No append idempotency.', validation + ' ' + notFound],
  evidence: ['POST', resource + '/evidence', 'Validate and record an observation.', ':id is the MongoDB investigation ID.', 'Required source, service, environment, observedAt (ISO datetime), provenance (nonempty), type metric/log/trace/deploy/note and object payload. Optional eventTime and ingestedAt (ISO), clockOffsetMs (±86,400,000), clockUncertaintyMs (0–3,600,000) and observationKey (1–200).', append, notFound + ' ' + validation + ' ' + writeConflict],
  hypothesis: ['POST', resource + '/hypotheses', 'Create an unverified candidate.', ':id is the MongoDB investigation ID.', 'Required nonempty text. Optional rationale, category, service, environment, supportingEvidenceIds and contradictingEvidenceIds. References must name stored evidence in this investigation.', append + ' The record starts verified: false.', notFound + ' ' + validation + ' ' + invalidReference + ' ' + writeConflict],
  deployment: ['POST', resource + '/deployments', 'Record a GitHub commit verification attempt.', ':id is the MongoDB investigation ID.', 'Required owner, repo, and 40 hexadecimal characters for sha. Owner and repo allow alphanumeric characters, underscore, dot and hyphen.', append + ' The response carries verification and checkedAt. Upstream failures are stored as verification statuses.', notFound + ' ' + validation + ' ' + writeConflict],
  recovery: ['POST', resource + '/recovery', 'Record a metric assessment.', ':id is the MongoDB investigation ID.', 'Required metric, unit, threshold (finite), direction below/above, beforeWindow and scope. Supply a finite before value or baselineWindow. Optional finite after, afterWindow, cited evidenceIds, ISO incidentTime and fixTime, windowBounds pairs of ISO dates, toleranceMs (0–300,000), and baseline/degraded/after arrays of finite samples. The clock-aligned path needs dated boundaries and cited readings.', append + ' The response includes the classified assessment and its reason.', notFound + ' ' + validation + ' ' + invalidReference + ' ' + writeConflict],
  analysis: ['GET', resource + '/analysis', 'Review coverage, conflicts, code checks and aggregate recovery.', ':id is the MongoDB investigation ID.', 'No body.', '200 derived view. No writes.', notFound],
  intelligence: ['GET', resource + '/intelligence', 'Read correlation findings, diagnosis and the next evidence suggestions.', ':id is the MongoDB investigation ID.', 'No body.', '200 findings, hypotheses (ranking and decision), and acquisition. No writes.', notFound],
  counterfactuals: ['GET', resource + '/counterfactuals', 'Check which observation removals change the diagnosis.', ':id is the MongoDB investigation ID.', 'No body.', '200 results for up to six removal trials using evidence cited by the first two candidates. Each result reports whether the recommendation changed. No writes.', notFound],
  graph: ['GET', resource + '/graph', 'Read typed nodes and relationships.', ':id is the MongoDB investigation ID.', 'No body.', '200 derived nodes and edges with evidence IDs. No writes.', notFound],
  replay: ['GET', resource + '/replay', 'Reconstruct the data available at a cutoff.', ':id is the investigation ID. Optional at is ISO datetime. Optional exclude is a single observation ID string.', 'No body.', '200 available evidence, ranking, recovery, checkpoints, visible deployments and recommendations. No writes.', notFound + ' 400 INVALID_REPLAY_QUERY for invalid at or a non-string exclusion.'],
  handoff: ['GET', resource + '/handoff', 'Prepare an evidence-linked handoff.', ':id is the MongoDB investigation ID.', 'No body.', '200 prompt (Markdown string) and evidenceReferences. No writes.', notFound],
  export: ['GET', resource + '/export', 'Export an investigation as JSON or its handoff as Markdown.', ':id is the investigation ID. Set format=markdown for the same prompt as the handoff route.', 'No body.', '200 investigation JSON by default, or text/markdown with format=markdown. No writes.', notFound],
};
const shellQuote = (value) => "'" + value.replaceAll("'", "'\\''") + "'";
const baseUrl = 'http://localhost:3001/api';
const samplePath = (key) => endpoints[key][1].replace(':id', E.id) + ({
  list: '?service=checkout&environment=staging',
  replay: '?at=2026-01-20T11%3A19%3A00.000Z&exclude=T1',
}[key] || '');
function requestExample(key, variant) {
  const [method] = endpoints[key];
  const path = baseUrl + samplePath(key);
  const payload = E.requests[key];
  if (variant === 2) {
    const options = payload ? ', {\n  method: ' + JSON.stringify(method) + ',\n  headers: { "Content-Type": "application/json" },\n  body: JSON.stringify(' + JSON.stringify(payload, null, 2).replaceAll('\n', '\n  ') + '),\n}' : '';
    return 'const response = await fetch(' + JSON.stringify(path) + options + ');\nconsole.log(response.status, await response.json());';
  }
  const command = variant === 1 ? 'curl.exe' : 'curl';
  if (!payload) return command + ' "' + path + '"';
  if (variant === 1) return '$body = @\'\n' + JSON.stringify(payload, null, 2) + '\n\'@\n$body | curl.exe -X ' + method + ' "' + path + '" -H "Content-Type: application/json" --data-binary "@-"';
  return command + ' -X ' + method + ' "' + path + '" -H "Content-Type: application/json" --data-raw ' + shellQuote(JSON.stringify(payload));
}
function EndpointGroup({ keys }) {
  const [variant, select] = useState(0);
  return <div className="doc-endpoints"><Choices label="Request example format" options={['curl', 'PowerShell', 'JavaScript fetch']} selected={variant} onChange={select}/>
    {keys.map((key) => {
      const [method, path, purpose, params, body, success, errors] = endpoints[key];
      return <details key={key} open={keys.length === 1}>
        <summary><span className="doc-method">{method}</span>{' '}<code>{path}</code> · {purpose}</summary>
        <dl><dt>Parameters</dt><dd>{params}</dd><dt>Request body</dt><dd>{body}</dd><dt>Persistence and success</dt><dd>{success}</dd><dt>Errors</dt><dd>{errors}</dd></dl>
        <CodeBlock label={'Copy ' + method + ' ' + path + ' request'}>{requestExample(key, variant)}</CodeBlock>
        {key === 'export' && <p>For the Markdown variant use <code>{samplePath(key)}?format=markdown</code>. The response is the prompt text rather than a JSON object.</p>}
        <details className="doc-transcript"><summary>Example successful response</summary><CodeBlock label={'Copy ' + key + ' response'}>{JSON.stringify(E.responses[key], null, 2)}</CodeBlock></details>
      </details>;
    })}
  </div>;
}
export const api = {
  title: 'API reference', slug: 'api-reference',
  summary: 'The workspace uses an Express JSON API under /api. These request and response examples use synthetic data. Read operations, writes, and replay have distinct behaviours.',
  sections: [
    section('contract', 'Conventions and common errors', <><p>For local development use <code>http://localhost:3001/api</code> from a terminal or <code>/api</code> through the Vite frontend. Send <code>Content-Type: application/json</code> for writes. Replace the example investigation ID with an ID returned by your own local API. Example observation IDs such as L1 identify synthetic fixture records. The app generates UUIDs for appended records.</p>
      <Note title="Use a disposable investigation for writes">The examples are copyable commands, not live write controls. Setup and test instructions use separate development and test targets. Unexpected exceptions return 500 INTERNAL_ERROR with a generic message.</Note>
      <Table caption="Error envelope and route-specific codes" headings={['HTTP', 'Code', 'When returned']} rows={[
        ['400', 'VALIDATION_ERROR', 'Invalid JSON or request schema. Schema violations carry details.'],
        ['400', 'INVALID_EVIDENCE_REFERENCE', 'An evidence ID supplied to a hypothesis or recovery append is unknown in this investigation.'],
        ['400', 'INVALID_REPLAY_QUERY', 'An invalid replay cutoff or non-string exclusion was provided.'],
        ['404', 'NOT_FOUND', 'The investigation ID is invalid or the record does not exist.'],
        ['409', 'IDEMPOTENCY_CONFLICT', 'An append key is reused for a different validated body in the same append type and investigation.'],
        ['500', 'INTERNAL_ERROR', 'An unexpected server exception occurred.'],
      ]}/><CodeBlock label="Copy endpoint catalog">{Object.values(endpoints).map(([method, path]) => method + ' ' + path).join('\n')}</CodeBlock></>),
    section('investigations-endpoints', 'Health and investigations', <EndpointGroup keys={['health','list','create','read','edit']}/>),
    section('append-endpoints', 'Evidence, hypotheses and deployment checks', <><p>For these append operations and recovery, <code>Idempotency-Key</code> is optional. If supplied, use 1–128 letters, digits, periods, underscores or hyphens. Keys are scoped by investigation and append array. Keep the same key and validated body on a retry.</p><EndpointGroup keys={['evidence','hypothesis','deployment']}/></>),
    section('recovery-endpoint', 'Create a recovery assessment', <><p>Each evidence ID must come from an observation in the same investigation. Create the cited observations before copying the worked request. The example uses clock-aligned sparse assessment.</p><EndpointGroup keys={['recovery']}/></>),
    section('analysis-endpoints', 'Analysis, intelligence, graph and replay', <EndpointGroup keys={['analysis','intelligence','counterfactuals','graph','replay']}/>),
    section('handoff-endpoints', 'Handoff and export', <><EndpointGroup keys={['handoff','export']}/><Sources paths={['server/src/routes/investigations.js', 'server/src/app.js', 'server/src/schemas.js', 'server/test/persistence.test.js', 'docs/api.md']}/></>),
  ],
};
