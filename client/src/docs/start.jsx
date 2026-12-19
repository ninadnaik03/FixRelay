import React, { useState } from 'react';
import { CodeBlock, Choices, Connector, DocLink, Flow, Note, Sources, Table, section } from './blocks.jsx';

const system = [
  ['Browser', [
    ['Homepage', 'The public landing page introduces the product and loads a compact benchmark projection.'],
    ['Synthetic demo', 'A browser timeline plays deterministic fixtures. Example diagnosis scores are computed at build time. The player makes no operational API requests.'],
    ['Workspace', 'React sends operational requests through /api and renders returned evidence, conflicts, rankings, and assessments.'],
    ['Documentation', 'These pages can be read without the API. Their examples use local fixtures and computed results.'],
  ]],
  ['Application', [
    ['Express API', 'Express parses JSON and routes /api requests. The evidence append route finds the investigation, then validates the request.'],
    ['Zod schemas', 'Endpoint-specific schemas validate the envelope, metadata, timestamps, and supported values. Domain checks interpret the contents.'],
    ['Domain functions', 'Pure functions derive coverage, conflicts, graph, ranking, recovery, replay, and a handoff.'],
    ['Error middleware', 'Validation returns structured details. Missing records and some conflicts return specific route errors. Unexpected failures yield a generic 500.'],
  ]],
  ['Data and external', [
    ['MongoDB', 'Mongoose persists investigation documents with evidence, hypotheses, deployment checks, and recovery assessments.'],
    ['GitHub', 'The optional commit route calls the public GitHub API with a fixed host, timeout, bounded response, and exact SHA comparison.'],
  ]],
  ['Research', [
    ['Synthetic generators', 'Generators emit controlled observations, candidates, scenario families, and separately stored expected outcomes.'],
    ['Frozen evaluator', 'Rankers receive only projected inputs. The evaluator joins labels after reasoning, compares baselines, and records reports.'],
    ['Benchmark projection', 'The build validates and selects compact measurements for public charts. Operational reasoning receives no evaluation labels.'],
  ]],
];
const connections = [
  ['Homepage', 'Synthetic demo'], ['Workspace', 'Express API'], ['Express API', 'Zod schemas'], ['Express API', 'Domain functions'],
  ['Express API', 'MongoDB'], ['Express API', 'GitHub'], ['Synthetic generators', 'Frozen evaluator'],
  ['Frozen evaluator', 'Benchmark projection'], ['Benchmark projection', 'Homepage'],
];
const dataPaths = [
  ['Operational records', ['Workspace', 'Express API', 'MongoDB']],
  ['Published measurements', ['Synthetic generators', 'Frozen evaluator', 'Benchmark projection', 'Homepage']],
  ['Local demonstration', ['Demo fixtures', 'Synthetic demo']],
];

function ArchitectureMap() {
  const [selected, select] = useState('Workspace');
  const description = system.flatMap(([, nodes]) => nodes).find(([name]) => name === selected)[1];
  const related = (a, b) => a === selected || b === selected;
  const edges = connections.filter(([a, b]) => related(a, b));
  return <figure className="doc-figure"><figcaption>FixRelay system map</figcaption>
    <div className="doc-system-paths" aria-label="Main data paths">{dataPaths.map(([label, nodes]) => <div key={label}>
      <strong>{label}</strong><ol>{nodes.map((node, index) => <li key={node} data-active={selected === node}>
        {node}{index < nodes.length - 1 && <Connector/>}</li>)}</ol>
    </div>)}</div>
    <div className="doc-map">{system.map(([group, nodes]) => <div key={group}><strong>{group}</strong>
      {nodes.map(([name]) => <button type="button" key={name} aria-pressed={selected === name} onClick={() => select(name)}>{name}</button>)}
    </div>)}</div>
    <p className="doc-flow-detail" aria-live="polite"><strong>{selected}.</strong> {description}</p>
    {edges.length > 0 && <ul className="doc-map-edges" aria-label="Selected connections">{edges.map(([a, b]) => <li key={a + b} data-active="true">{a}<Connector/>{b}</li>)}</ul>}
    <details className="doc-transcript"><summary>Read the full architecture and connections</summary>
      <dl>{system.flatMap(([, nodes]) => nodes.map(([name, detail]) => <React.Fragment key={name}><dt><strong>{name}</strong></dt><dd>{detail}</dd></React.Fragment>))}</dl>
      <ul>{connections.map(([from, to]) => <li key={from + to}>{from} → {to}</li>)}</ul>
    </details>
  </figure>;
}

const platforms = ['Windows PowerShell', 'Windows CMD', 'macOS / Linux'];
const clone = 'git clone https://github.com/ninadnaik03/FixRelay.git\ncd FixRelay\n';
const setup = [
  clone + 'npm.cmd ci\nCopy-Item .env.example .env',
  clone + 'npm ci\ncopy .env.example .env',
  clone + 'npm ci\ncp .env.example .env',
];
const check = [
  "Invoke-RestMethod http://localhost:3001/api/health",
  "curl.exe http://localhost:3001/api/health",
  "curl http://localhost:3001/api/health",
];
function PlatformSetup() {
  const [index, select] = useState(0);
  return <><Choices label="Shell" options={platforms} selected={index} onChange={select}/>
    <p>Run from a fresh checkout. If you already have a root <code>.env</code>, edit it in place and skip the copy.</p>
    <CodeBlock label="Copy installation commands">{setup[index]}</CodeBlock>
    <p>Wait for MongoDB to accept connections, then start both workspaces from the root.</p>
    <CodeBlock label="Copy development command">{(index === 0 ? 'npm.cmd' : 'npm') + ' run dev'}</CodeBlock>
    <p>In a second terminal, check Express. The response carries <code>status: ok</code>. Then open <a href="http://localhost:5173">http://localhost:5173</a> and confirm the workspace lists investigations.</p>
    <CodeBlock label="Copy health check">{check[index]}</CodeBlock>
  </>;
}

export const start = [
  {
    title: 'Introduction', heading: 'From incident to resolution.', slug: 'introduction',
    summary: 'FixRelay gives responders one investigation in which to connect a symptom, the observations that explain it, a proposed repair, and the measurements that determine whether the service recovered.',
    sections: [
      section('workflow', 'Follow an investigation', <><Flow title="From the first report to a recovery assessment" steps={[
        ['Incident reported', 'A responder opens a record for a service and environment, then describes the symptom.'],
        ['Evidence collected', 'Add measurements, logs, traces, changes and notes from their original sources.'],
        ['Evidence validated', 'The API validates the record. Coverage and comparable-measurement conflicts become visible on review.'],
        ['Dependencies examined', 'Trace observations connect a caller to peers, helping explain how a symptom could propagate.'],
        ['Causes ranked', 'Candidate explanations compete on scoped evidence. The reasoner can withhold a recommendation.'],
        ['Repair handoff prepared', 'Export a Markdown brief containing citations, verified file references, proposed tests, and recovery conditions.'],
        ['Recovery assessed', 'Compare defensible baseline, degraded, and post-fix observations before calling the recovery verified.'],
      ]}/><p>Useful evidence often sits in several tools. A deploy record establishes when a change happened. A trace shows which dependency was involved. A scoped log can tell you where a mechanism was observed. Combining those records by service, environment, and time makes the investigation reproducible by another engineer.</p></>),
      section('checkout-example', 'Worked example · checkout deployment regression', <><Table caption="Synthetic checkout incident" headings={['Stage', 'What the responder observes', 'What FixRelay can conclude']} rows={[
        ['Before investigation', 'Checkout latency rises near a deployment.', 'The order suggests a candidate. A nearby release alone supplies no mechanism-specific confirmation.'],
        ['Evidence review', 'A release-linked log and an independent request trace point to the checkout retry path.', 'The deployment hypothesis can outrank a dependency explanation when local evidence corroborates it.'],
        ['After rollback', 'Several comparable readings stay below the recovery threshold across a sustained interval.', 'A verified pass requires the observed series to satisfy the window and stability checks.'],
      ]}/><p>The resulting Code0 handoff gives the next engineer the evidence IDs, candidate explanation, test ideas, and conditions for verifying or rolling back a fix.</p>
        <p><DocLink to="reasoning-methodology">Work through the scores</DocLink> · <DocLink to="recovery-verification">Compare all four recovery outcomes</DocLink></p></>),
      section('who-should-use-it', 'Use the workspace or review the research', <><p>FixRelay is designed for on-call engineers, service owners, and engineering reviewers who need to trace a conclusion to its evidence. The public demo and benchmark use synthetic incidents. Workspace observations come from records you enter or provide through the API. There is no live Vörr telemetry connection.</p>
        <div className="docs-actions"><DocLink to="quick-start">Quick start</DocLink><DocLink to="architecture">Architecture</DocLink><DocLink to="investigation-workflow">Investigation workflow</DocLink><a href="#benchmarks">Benchmarks</a><a className="primary" href="#/workspace">Open workspace</a></div></>),
    ],
  },
  {
    title: 'Quick start', slug: 'quick-start',
    summary: 'Start a local MERN workspace, confirm Express and MongoDB are reachable, and run the same verification commands used by the repository.',
    sections: [
      section('prerequisites', 'Prepare a local environment', <><p>Use Node.js 24 and npm 11, the runtime and package manager documented for this repository. Start MongoDB Community Server locally or provide a reachable MongoDB connection for a database you control. The default local development port is 27017 for MongoDB and 3001 for Express. Use a distinct MongoDB test database.</p><Flow title="Local setup sequence" steps={[
        ['Install prerequisites', 'Check node --version and npm --version, then start MongoDB.'],
        ['Install the lockfile', 'Use npm ci from the root to install the client, server, and test dependencies together.'],
        ['Configure the root environment', 'Copy .env.example to .env on a fresh checkout. Set the development and test database targets.'],
        ['Start and verify', 'Run both workspaces. Check the API health endpoint, then load the browser workspace.'],
      ]}/><PlatformSetup/></>),
      section('environment', 'Environment reference', <><Table caption="Root .env variables" headings={['Variable', 'Purpose', 'Required', 'Safe example', 'Behaviour']} rows={[
        [<code>MONGODB_URI</code>, 'Operational database', 'For the API', <code>mongodb://127.0.0.1:27017/fixrelay</code>, 'The server loads the root .env before connecting. An existing shell value takes precedence.'],
        [<code>MONGODB_TEST_URI</code>, 'Tests and isolated API measurements', 'For database-backed checks', <code>mongodb://127.0.0.1:27017/fixrelay_test</code>, 'Use the fixrelay_test database name. The tests derive separate run databases.'],
        [<code>PORT</code>, 'Express listen port', 'Optional', <code>3001</code>, 'Vite proxies /api to port 3001 by default. If you change the API port, point the proxy at the new target.'],
      ]}/><CodeBlock label="Copy example environment">{'MONGODB_URI=mongodb://127.0.0.1:27017/fixrelay\nMONGODB_TEST_URI=mongodb://127.0.0.1:27017/fixrelay_test\nPORT=3001'}</CodeBlock><p>Keep credentials in your environment. The example values are local defaults. Do not paste private connection strings into documentation or incident evidence.</p></>),
      section('build-and-test', 'Run the frontend, build, and verify', <><CodeBlock label="Copy build and test commands">{'npm run dev --workspace client\nnpm run lint\nnpm test\nnpm run build\nnpm run test:browser'}</CodeBlock><p>Use <code>npm.cmd</code> in PowerShell where script execution is restricted. Run the frontend-only command in its own terminal. The public pages, synthetic demo, and documentation work without MongoDB. Operational screens require Express. The build writes static assets into <code>client/dist</code>; Express serves the API independently.</p><p>Set the isolated test URI before running API or browser tests. Browser tests use installed Chrome locally on Windows. CI installs the Playwright Chromium runtime. Synthetic scenarios are optional and can be added with <code>npm run seed --workspace server</code>.</p></>),
      section('troubleshooting', 'Diagnose local startup problems', <><Table caption="Symptoms and next checks" headings={['Symptom', 'What to check']} rows={[
        ['MONGODB_URI is required', 'Confirm the root .env exists and contains MONGODB_URI. Start from the root so you use the documented workspace scripts.'],
        ['MongoDB selection timeout', 'Verify the host, port, credentials if used, and that MongoDB is listening. Express connects before it starts serving.'],
        ['Port is already in use', 'Identify the process on the configured port. Stop your duplicate development process or update the API port and Vite proxy together.'],
        ['Install or Vite refresh errors', 'Use the checked-in lockfile and npm ci. The historical mixed-major Vite error was fixed by aligning the client with the installed Vite 8 toolchain.'],
        ['Homepage works but workspace cannot load', 'Check /api/health on port 3001, then the Vite proxy. The static client can be available even when the API is down.'],
        ['PowerShell rejects npm.ps1', 'Run npm.cmd rather than changing execution policy. CMD and typical Unix shells use npm.'],
      ]}/><Sources paths={['README.md', '.env.example', 'package.json', 'client/vite.config.js', 'server/src/index.js', 'server/test/startup.test.js', 'docs/startup-defects.md']}/></>),
    ],
  },
  {
    title: 'Architecture', slug: 'architecture',
    summary: 'The React workspace calls an Express API backed by MongoDB. Domain functions analyse stored observations on demand. The static demo and offline evaluation have separate inputs and responsibilities.',
    sections: [
      section('system-map', 'Interactive system map', <><ArchitectureMap/><p>React, Express, Mongoose, and MongoDB share a JavaScript toolchain. A single investigation document keeps related observations and citations together and supports atomic array updates for individual append operations. Pure analysis functions can be tested and evaluated without a database. The trade-off is that a large investigation grows as a single document and several derived views can recalculate on read.</p></>),
      section('request-lifecycle', 'Follow an Add evidence request', <><Flow title="Add evidence · request lifecycle" steps={[
        ['Submit the form', 'The responder provides type, source, scope, timestamp, provenance, and a JSON object.'],
        ['Prepare the request', 'React converts the local timestamp to ISO, parses the payload, and POSTs the JSON to /api/investigations/:id/evidence.'],
        ['Receive and locate', 'Express parses JSON and looks up the investigation through withItem. A missing or malformed ID returns 404 before evidence-body validation.'],
        ['Validate the body', 'Zod checks the type, timestamps, scope, source, provenance and payload object.'],
        ['Persist the record', 'A generated UUID and addedAt are appended with an atomic $push. A supplied key adds a write condition that prevents a duplicate append.'],
        ['Return the entry', 'A new observation returns 201. A successful idempotent replay returns 200 with the existing record.'],
        ['Derive updated views', 'Follow-up requests reload the detail, analysis and handoff. Intelligence and graph reads derive their output from saved evidence.'],
        ['Render the update', 'The workspace displays the saved observation and updated assessment. A write error stays in the form for correction.'],
      ]}/><Note title="The response is the observation"><code>POST /evidence</code> returns the saved entry. The workspace's follow-up reads derive conflicts, coverage, diagnosis and the handoff.</Note></>),
      section('persistence', 'One investigation document', <><Table caption="Stored data and derived views" headings={['Data', 'Ownership', 'Reason']} rows={[
        ['Scope and lifecycle', 'Investigation model', 'Title, service, environment, summary, status, synthetic flag and Mongoose timestamps.'],
        ['Evidence and hypotheses', 'Embedded arrays', 'A generated observation ID stays stable. A hypothesis can cite supporting or contradicting IDs on the same investigation.'],
        ['Deployment checks and recovery', 'Embedded arrays', 'Verification metadata and recovery inputs are retained for replay and export.'],
        ['Coverage, graph, decisions and handoff', 'Domain output', 'Computed on read so a new observation changes the analysis without a separate model update.'],
        ['Benchmark labels', 'Offline evaluation artifacts', 'Used by scoring after prediction. They never enter workspace investigations or runtime diagnosis.'],
      ]}/><p>Idempotency applies to the four append endpoints. A caller may supply a key per investigation and append type. Repeating the same validated body returns 200 and the existing record. A different body under the same key returns 409. Concurrent requests still produce one stored record. Optional GitHub preparation can occur before the atomic write, so this is a persistence guarantee.</p></>),
      section('module-map', 'Modules, errors and trust boundaries', <><Table caption="Repository module map" headings={['Path', 'Responsibility']} rows={[
        [<code>client/src</code>, 'Public pages, React workspace, documentation components and read-only synthetic examples.'],
        [<code>server/src/routes</code>, 'Routing, validation failures, request orchestration, and persistence operations.'],
        [<code>server/src/domain</code>, 'Evidence comparison, dependency relationships, diagnosis, recovery, replay and handoff.'],
        [<code>server/src/models</code>, 'Mongoose investigation schema and timestamps.'],
        [<code>server/src/services</code>, 'Bounded public GitHub commit requests.'],
        [<code>benchmark</code>, 'Versioned generators, inputs, labels, evaluators, and results.'],
        [<code>server/test</code>, 'Domain, integrity and API regression tests. Browser suites run under browser/.'],
      ]}/><p>The API distinguishes missing documents, invalid requests and evidence references, replay query errors, and idempotency conflicts. Unexpected exceptions receive a generic error. GitHub outcomes are saved as verification status on the deployment record. An investigation, GitHub response, and generated handoff all represent different trust boundaries. The current API has no authentication or tenant isolation.</p><Sources paths={['server/src/app.js', 'server/src/routes/investigations.js', 'server/src/schemas.js', 'server/src/models/Investigation.js', 'server/test/persistence.test.js', 'docs/architecture.md']}/></>),
    ],
  },
];
