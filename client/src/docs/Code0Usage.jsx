import React, { useEffect } from 'react';
import { Flow, Sources, repo } from './blocks.jsx';
import { code0Activities } from './code0-activities.js';
import './technical-docs.css';

const problemHistory = [
  ['MongoDB configuration', 'The API did not start unless MONGODB_URI was exported manually. The server workspace launched from server/, so dotenv was looking in the wrong directory. The startup fix explicitly resolves the root .env. A regression test starts the server in the workspace without an inherited URI. My earlier Compass check verified connectivity independently of the app startup path.'],
  ['Vite development refresh', 'The browser showed a blank development page and Missing field moduleType. The recorded diagnosis found mixed Vite majors between the client and React refresh wrapper. The repository aligned them on Vite 8 and the regression exercised the real development configuration. The earlier local production-build check established a different property because production did not reproduce that refresh failure. The record does not identify Code0 as the tool that resolved this specific finding.'],
  ['Tooling transition and benchmark integrity', 'Code0 reported that its 400 daily tool calls were used. I continued subsequent work with standalone OpenAI Codex. A later benchmark check failed on Linux because historical Windows CRLF text had a different digest. The fix verified normalized text while preserving the original checksum and archived results. That later work belongs to the standalone Codex phase.'],
];

export default function Code0Usage({ anchor }) {
  useEffect(() => {
    if (!anchor) return;
    const target = document.getElementById(anchor);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView();
  }, [anchor]);
  return <main className="main docs technical-docs code0-journal" id="main">
    <article className="docs-article" aria-labelledby="journal-heading">
      <p className="journal-label">DEVELOPMENT JOURNAL</p>
      <h1 id="journal-heading">How I built FixRelay with Code0.</h1>
      <p className="journal-subtitle">The decisions, debugging sessions and lessons behind the application.</p>
      <p className="journal-author"><strong>Ninad Nagaraj Naik</strong> · Developer of FixRelay</p>
      <p>I built FixRelay for a practical MERN development assessment. I used the Code0 VS Code extension in the early development work item, then used the source, tests, and the application itself to check the result. These are the activities I can connect to the development record.</p>
      <nav className="doc-contents" aria-label="Journal contents"><ul>
        {code0Activities.map(({ id, title }) => <li key={id}><a href={'#/code0-usage/' + id}>{title}</a></li>)}
        <li><a href="#/code0-usage/problem-solving">Problem-solving timeline</a></li><li><a href="#/code0-usage/independent-verification">Independent verification</a></li>
      </ul></nav>
      {code0Activities.map((activity, index) => <section className="doc-section" tabIndex={-1} id={activity.id} key={activity.id} aria-labelledby={activity.id + '-heading'}>
        <h2 id={activity.id + '-heading'}>{index + 1}. {activity.title}</h2>
        <dl className="journal-facts">
          <div><dt>The problem I was solving</dt><dd>{activity.problem}</dd></div>
          <div><dt>How I used Code0</dt><dd>{activity.assistance}</dd></div>
          <div><dt>Engineering decision</dt><dd>{activity.decision}</dd></div>
          <div><dt>What I independently verified</dt><dd>{activity.verification}</dd></div>
          <div><dt>Outcome</dt><dd>{activity.outcome}</dd></div>
        </dl>
        <details className="doc-transcript"><summary>Implementation evidence</summary><Sources paths={activity.paths}/><p><a href={repo + '/commit/9bf2989'}>Initial MVP implementation</a> · <a href={repo + '/pull/1'}>Merged MVP pull request</a></p></details>
      </section>)}
      <section className="doc-section" id="problem-solving" tabIndex={-1}><h2>What went wrong, and how I worked through it.</h2>
        <ol>{problemHistory.map(([title, detail]) => <li key={title}><strong>{title}.</strong> {detail}</li>)}</ol>
        <Sources paths={['docs/startup-defects.md', 'docs/overnight/v1-audit.md', 'docs/incident-intelligence-v4/report.md']}/>
        <p><a href={repo + '/commit/6eb130c'}>Cross-platform integrity fix</a></p>
      </section>
      <section className="doc-section" id="independent-verification" tabIndex={-1}><h2>What I verified before trusting the implementation.</h2>
        <Flow title="Development review and verification" steps={[
          ['Define', 'I scoped the first release around durable evidence, persistence, and a reproducible handoff.'],
          ['Request assistance', 'I used the approved Code0 work item to organise implementation and verification.'],
          ['Review the result', 'I kept independent checks in the record and relied on linked code and tests for the details.'],
          ['Test behaviour', 'I checked MongoDB connectivity and independently ran the frontend production build. The agent exercised API and browser scenarios.'],
          ['Investigate failures', 'A successful build and a functioning development server exercise different paths. The project records the startup and refresh regressions separately.'],
          ['Refine', 'Verification uncovered scope problems, timing races, and later benchmark shortcuts that needed separate fixes.'],
          ['Verify again', 'Use clean inputs, isolated databases, and frozen benchmark artifacts when repeating checks.'],
        ]}/>
        <h3>Where Code0 helped, and where I took responsibility.</h3>
        <p>Code0 helped structure and implement the early work item. I provided the project scope, approved the plan, set up the local database, and independently checked the production build. I use the linked tests and project artifacts to distinguish what was personally checked from what was verified by automation.</p>
        <p>After Code0 reached its daily tool-call limit, I continued subsequent engineering with standalone OpenAI Codex. Later research benchmarks, the frontend refinement, and this expanded documentation belong to that standalone phase. FixRelay’s own Code0 handoff is a Markdown export a responder can review and copy. It is separate from how I used the Code0 extension to build FixRelay.</p>
        <p><a href={repo + '/blob/0af7076/docs/code0-usage.md'}>Read the development usage record ↗</a> · <a href="#/docs/codezero-handoff">Read the product handoff documentation</a></p>
      </section>
    </article>
  </main>;
}
