import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import Replay from './Replay.jsx';
import EvidenceRecommendations from './EvidenceRecommendations.jsx';
import logo from './logo.svg';
import processFlow from './process-flow.svg';
import benchmark from '../../benchmark/results/heldout/app-summary.json';
import openSetBenchmark from '../../benchmark/v3/results/app-summary.json';
import intelligenceBenchmark from '../../benchmark/v4/results/app-summary.json';

async function api(path, options = {}) {
  const response = await fetch('/api' + path, { headers: { 'Content-Type': 'application/json' }, ...options });
  const body = response.headers.get('content-type')?.includes('json') ? await response.json() : await response.text();
  if (!response.ok) throw new Error(body.error?.message || 'Request failed: ' + response.status);
  return body;
}

const date = (value) => value ? new Date(value).toLocaleString() : '—';
const tabs = ['Overview', 'Evidence', 'Code changes', 'Recovery', 'Replay'];
function Field({ label, ...props }) { return <label className="field"><span>{label}</span><input {...props}/></label>; }

const percent = (value) => (100 * value).toFixed(1) + '%';

function OpenSetBenchmark() {
  const summary = openSetBenchmark;
  return <>
    <p>Synthetic v3 evaluated {summary.total.toLocaleString()} incidents from {summary.families.toLocaleString()} families, including {summary.challengeCases.toLocaleString()} shifted challenge cases.</p>
    <dl className="metadata">
      <div><dt>Challenge Top-1</dt><dd>{percent(summary.top1.value)} ({summary.top1.num}/{summary.top1.den})</dd></div>
      <div><dt>Accuracy when answering</dt><dd>{percent(summary.selective.value)} ({summary.selective.num}/{summary.selective.den})</dd></div>
      <div><dt>Challenge coverage</dt><dd>{percent(summary.coverage.value)}</dd></div>
      <div><dt>Abstention when the cause was absent</dt><dd>{percent(summary.absentRecall.value)} ({summary.absentRecall.num}/{summary.absentRecall.den})</dd></div>
    </dl>
    <p>On the same challenge, the previous engine abstained on {percent(summary.priorAbsentRecall.value)} of omitted causes. Recovery macro-F1 with 25% missing observations was {summary.missingRecovery.value.toFixed(3)}.</p>
    <p>These are synthetic research results. Operational diagnosis displays evidence points and reasons for abstention.</p>
  </>;
}

function IntelligenceBenchmark() {
  const { total, families, challengeCount, top1, selective, coverage, omitted, oldOmitted, robustRecovery } = intelligenceBenchmark;
  return <>
    <p>V4 generated {total.toLocaleString()} synthetic incidents from {families.toLocaleString()} scenario family configurations. These results come from the {challengeCount.toLocaleString()}-incident distribution-shift challenge.</p>
    <dl className="metadata">
      <div><dt>Challenge Top-1</dt><dd>{percent(top1.value)} ({top1.num.toLocaleString()}/{top1.den.toLocaleString()} listed causes)</dd></div>
      <div><dt>Accuracy when answering</dt><dd>{percent(selective.value)} ({selective.num.toLocaleString()}/{selective.den.toLocaleString()} diagnoses)</dd></div>
      <div><dt>Challenge coverage</dt><dd>{percent(coverage.value)}</dd></div>
      <div><dt>Abstention when the cause was absent</dt><dd>{percent(omitted.value)} ({omitted.num.toLocaleString()}/{omitted.den.toLocaleString()} cases)</dd></div>
    </dl>
    <p>On the same challenge, PR #5 abstained on {percent(oldOmitted.value)} of omitted causes. On a fixed 1,000-case panel, recovery macro-F1 at 25% random observation loss was {robustRecovery.value.toFixed(3)}.</p>
    <p>These synthetic results are separate from operational investigations. In the workspace, diagnosis scores are evidence points.</p>
  </>;
}

function BenchmarkSummary() {
  const { metrics } = benchmark;
  return <>
    <p>Version {benchmark.version} · {benchmark.cases} held-out synthetic scenarios from {benchmark.families} families</p>
    <dl className="metadata">
      <div><dt>Root cause ranked first</dt><dd>{percent(metrics.top1.value)} ({metrics.top1.numerator}/{metrics.top1.denominator})</dd></div>
      <div><dt>Accuracy when answering</dt><dd>{percent(metrics.selectiveAccuracy.value)} ({metrics.selectiveAccuracy.numerator}/{metrics.selectiveAccuracy.denominator})</dd></div>
      <div><dt>Coverage</dt><dd>{percent(metrics.coverage.value)} ({metrics.coverage.numerator}/{metrics.coverage.denominator})</dd></div>
      <div><dt>Recovery macro-F1</dt><dd>{metrics.recoveryF1.value.toFixed(3)}</dd></div>
      <div><dt>False recovery verifications</dt><dd>{metrics.falseVerification.numerator} of {metrics.falseVerification.denominator} non-pass cases</dd></div>
    </dl>
    <p>The strongest baseline ranked {percent(benchmark.strongestBaselineTop1)} of labelled causes first. Dropping observations reduced FixRelay Top-1 to {percent(benchmark.missingTop1)}. Timestamp jitter reduced recovery macro-F1 to {benchmark.jitterRecoveryF1.toFixed(3)}.</p>
    <p>These controlled simulations share scoring conditions and are separate from workspace records. Run <code>npm run benchmark -- heldout</code> to reproduce the evaluation.</p>
  </>;
}

function Navigation({ view, setView, drawer, setDrawer, dialog }) {
  useEffect(() => {
    if (!drawer) return;
    const previous = document.activeElement;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setDrawer(false);
      if (event.key === 'Tab') {
        const controls = [...document.querySelectorAll('.site-nav button:not([disabled])')];
        if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls.at(-1)?.focus(); }
        else if (!event.shiftKey && document.activeElement === controls.at(-1)) { event.preventDefault(); controls[0]?.focus(); }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.querySelector('.nav-close')?.focus();
    return () => { document.removeEventListener('keydown', onKeyDown); previous?.focus(); };
  }, [drawer, setDrawer]);
  const select = (name) => { setView(name); setDrawer(false); };
  return <><header className="site-header" inert={!!dialog}>
    <button className="brand" type="button" onClick={() => select('Overview')}><img className="mark" src={logo} alt=""/><span>FixRelay</span></button>
    <button className="nav-toggle" type="button" aria-label="Open navigation" aria-expanded={drawer} aria-controls="site-nav" onClick={() => setDrawer(true)}>Menu <span aria-hidden="true">☰</span></button>
    <nav id="site-nav" className={'site-nav' + (drawer ? ' open' : '')} aria-label="Main navigation"><button className="nav-close" type="button" onClick={() => setDrawer(false)} aria-label="Close navigation">×</button>{['Overview', 'Investigations', 'Documentation'].map((name) => <button type="button" key={name} className={view === name ? 'active' : ''} aria-current={view === name ? 'page' : undefined} onClick={() => select(name)}>{name}</button>)}<span className="workspace-indicator"><i/>Local workspace</span></nav>
  </header>{drawer && <div className="navscrim" onClick={() => setDrawer(false)}/>}</>;
}
function App() {
  const [view, setView] = useState('Investigations');
  const [items, setItems] = useState([]);
  const [item, setItem] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [prompt, setPrompt] = useState('');
  const [tab, setTab] = useState('Overview');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [dialog, setDialog] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [chapter, setChapter] = useState(0);
  const [drawer, setDrawer] = useState(false);
  async function load(id) {
    try {
      setError('');
      const list = await api('/investigations');
      setItems(list);
      const selected = id || list[0]?._id;
      if (selected) {
        const [detail, result, handoff] = await Promise.all([api('/investigations/' + selected), api('/investigations/' + selected + '/analysis'), api('/investigations/' + selected + '/handoff')]);
        setItem(detail); setAnalysis(result); setPrompt(handoff.prompt);
        history.replaceState({}, '', '#' + selected);
      } else { setItem(null); setAnalysis(null); setPrompt(''); }
    } catch (cause) { setError(cause.message); } finally { setLoading(false); }
  }
  useEffect(() => { load(location.hash.slice(1)); }, []);
  async function submit(event, path, transform = (data) => data, method = 'POST') {
    event.preventDefault();
    try {
      const result = await api(path, { method, body: JSON.stringify(transform(Object.fromEntries(new FormData(event.currentTarget)))) });
      await load(path === '/investigations' ? result._id : item?._id);
      setDialog(''); setNotice('Saved successfully');
    } catch (cause) { setError(cause.message); }
  }
  const shown = items.filter((entry) => (status === 'all' || entry.status === status) && (entry.title + ' ' + entry.service + ' ' + entry.environment).toLowerCase().includes(query.toLowerCase()));
  return <div className="shell"><Navigation view={view} setView={setView} drawer={drawer} setDrawer={setDrawer} dialog={dialog}/><main className="main" inert={!!dialog}>{error && <div role="alert" className="alert">{error}<button onClick={() => setError('')}>Dismiss</button></div>}{notice && <div role="status" className="notice">{notice}<button onClick={() => setNotice('')}>Dismiss</button></div>}{loading ? <p>Loading investigations…</p> : view === 'Investigations' ? <><div className="titlebar"><div><small>OPERATIONS</small><h1>Investigations</h1><p>Trace incidents from observation through verified recovery.</p></div><button className="primary" onClick={() => setDialog('create')}>+ New investigation</button></div><div className="metrics">{[['INVESTIGATIONS', items.length], ['OPEN', items.filter((x) => x.status === 'open').length], ['EVIDENCE RECORDS', items.reduce((n, x) => n + x.evidence.length, 0)], ['RECOVERY PASSES', items.reduce((n, x) => n + x.recovery.filter((r) => r.classification === 'pass').length, 0)]].map(([label, value]) => <div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div><div className="workspace"><section className="master" aria-label="Investigation list"><div className="sectionhead"><h2>All investigations</h2><span>{shown.length}</span></div><div className="filters"><input aria-label="Search investigations" placeholder="Search investigations" value={query} onChange={(e) => setQuery(e.target.value)}/><select aria-label="Filter status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="all">All statuses</option><option value="open">Open</option><option value="monitoring">Monitoring</option><option value="resolved">Resolved</option></select></div><div className="list">{shown.map((entry) => <button key={entry._id} className={item?._id === entry._id ? 'selected' : ''} onClick={() => { setTab('Overview'); load(entry._id); }}><div><strong>{entry.title}</strong><span className={'status ' + entry.status}>{entry.status}</span></div><small>{entry.service} · {entry.environment}</small><small>{entry.synthetic ? 'SYNTHETIC · ' : ''}{date(entry.updatedAt)}</small></button>)}{!shown.length && <p className="empty">{items.length ? 'No investigations match these filters.' : 'No investigations yet. Create one to begin.'}</p>}</div></section><section className="detail" aria-label="Investigation detail">{item ? <><div className="detailhead"><div><small>INVESTIGATION {item.synthetic && '· SYNTHETIC'}</small><h2>{item.title}</h2><p>{item.service} / {item.environment} · Updated {date(item.updatedAt)}</p></div><span className={'status ' + item.status}>{item.status}</span></div><div className="tabs" role="tablist" aria-label="Investigation sections">{tabs.map((name) => <button key={name} role="tab" aria-selected={tab === name} className={tab === name ? 'active' : ''} onClick={() => setTab(name)}>{name}</button>)}</div><div className="detailbody" role="tabpanel">{tab === 'Overview' && <><div className="detailmetrics"><div><strong>{item.evidence.length}</strong><small>OBSERVATIONS</small></div><div><strong>{analysis?.coverage.missing.length || 0}</strong><small>COVERAGE GAPS</small></div><div><strong>{analysis?.conflicts.length || 0}</strong><small>CONFLICTS</small></div></div><h3>Summary</h3><p>{item.summary || 'No summary added yet.'}</p><h3>Investigation details</h3><dl className="metadata">{[['Service', item.service], ['Environment', item.environment], ['Created', date(item.createdAt)], ['Status', item.status]].map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl><h3>Coverage and conflicts</h3><p>Missing: {analysis?.coverage.missing.join(', ') || 'none'}</p>{analysis?.conflicts.map((entry) => <p className="conflict" key={entry.evidenceIds.join()}>{entry.reason} ({entry.evidenceIds.join(', ')})</p>)}<button onClick={() => setDialog('edit')}>Edit investigation</button></>}{tab === 'Evidence' && <Evidence item={item} setDialog={setDialog}/ >}{tab === 'Code changes' && <CodeChanges item={item} prompt={prompt} setDialog={setDialog} setNotice={setNotice} setError={setError}/ >}{tab === 'Recovery' && <Recovery item={item} analysis={analysis} setDialog={setDialog}/>}{tab === 'Replay' && <Replay key={item._id} investigationId={item._id}/> }</div></> : <p className="empty">Select or create an investigation to begin.</p>}</section></div></> : view === 'Overview' ? <Overview items={items} openInvestigation={(id) => { setView('Investigations'); load(id); }} onCreate={() => setDialog('create')}/ > : <Documentation chapter={chapter} setChapter={setChapter}/>}</main>{dialog && <Dialog name={dialog} item={item} close={() => setDialog('')} submit={submit}/>}</div>;
}

function Intelligence({ item }) {
  const [data, setData] = useState(null);
  useEffect(() => { let active = true; Promise.all([api('/investigations/' + item._id + '/intelligence'), api('/investigations/' + item._id + '/graph')]).then(([intelligence, graph]) => { if (active) setData({ ...intelligence, graph }); }).catch(() => { if (active) setData(null); }); return () => { active = false; }; }, [item._id, item.evidence.length, item.hypotheses.length]);
  return <section className="intelligence"><h3>Incident intelligence</h3>{data ? <>
    <p>{data.hypotheses.abstain ? 'No leading hypothesis: ' + data.hypotheses.reason : 'Leading hypothesis: ' + data.hypotheses.ranked[0].text}</p>
    {data.hypotheses.status === 'suspected_missing_cause' && <p><strong>Suspected missing root cause.</strong> Review observations <code>{data.hypotheses.unknown.evidenceIds.join(', ')}</code>.</p>}
    <EvidenceRecommendations actions={data.acquisition}/>
    {!!data.hypotheses.ranked.length && <details><summary>Ranked hypotheses and score breakdown</summary>
      <p>Scores are heuristic evidence points. Candidate margin: {data.hypotheses.margin}. Duplicate observations ignored: {data.hypotheses.duplicateObservations}.</p>
      <ol>{data.hypotheses.ranked.map((candidate) => <li key={candidate.id}>
        <strong>{candidate.text}</strong> · {Number(candidate.score.toFixed(2))} points
        {candidate.missing.map((reason) => <p key={reason}>{reason}</p>)}
        {!!candidate.contributions.length && <ul>{candidate.contributions.map((part, index) => <li key={index}>
          {part.points > 0 ? '+' : ''}{part.points} {part.reason} <code>{part.evidenceIds.join(', ')}</code>
          {part.factors && <small> Reliability {part.factors.reliability} · relevance {part.factors.relevance}</small>}
        </li>)}</ul>}
      </li>)}</ol>
    </details>}
    {data.findings.map((finding) => <p key={finding.id}>{finding.reason} <code>{finding.evidenceIds.join(', ')}</code></p>)}
    <p>Evidence graph: {data.graph.nodes.length} nodes, {data.graph.edges.length} relationships.</p>
    <details><summary>Evidence graph relationships</summary>{data.graph.edges.map((edge, index) => <p key={index}><strong>{edge.type}</strong> · {edge.from} → {edge.to} · {edge.reason} <code>{edge.evidenceIds.join(', ')}</code></p>)}</details>
  </> : <p>Intelligence is loading or unavailable.</p>}</section>;
}
function Evidence({ item, setDialog }) { return <><Intelligence item={item}/><div className="sectionhead"><h3>Evidence timeline</h3><button onClick={() => setDialog('evidence')}>+ Add evidence</button></div><p>Observed facts retain source and provenance. Hypotheses remain unverified.</p>{item.evidence.map((entry) => <article className="entry" key={entry.id}><strong>{entry.type.toUpperCase()} · {entry.source}</strong><small>{date(entry.observedAt)} · {entry.service} / {entry.environment}</small><code>{entry.id}</code><pre>{JSON.stringify(entry.payload, null, 2)}</pre><small>Provenance: {entry.provenance}</small></article>)}{!item.evidence.length && <p className="empty">No evidence recorded yet.</p>}<div className="sectionhead"><h3>Unverified hypotheses</h3><button onClick={() => setDialog('hypothesis')}>+ Add hypothesis</button></div>{item.hypotheses.map((entry) => <p className="entry" key={entry.id}>{entry.text}</p>)}{!item.hypotheses.length && <p className="empty">No hypotheses recorded.</p>}</>; }
function CodeChanges({ item, prompt, setDialog, setNotice, setError }) {
  async function copy() { try { await navigator.clipboard.writeText(prompt); setNotice('Prompt copied'); } catch (cause) { setError(cause.message); } }
  async function exportMarkdown() { try { const markdown = await api('/investigations/' + item._id + '/export?format=markdown'); const url = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown' })); const link = document.createElement('a'); link.href = url; link.download = 'fixrelay-handoff.md'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); setNotice('Markdown exported'); } catch (cause) { setError(cause.message); } }
  return <><div className="sectionhead"><h3>Verified commits</h3><button onClick={() => setDialog('deployment')}>+ Verify commit</button></div>{item.deployments.map((entry) => <article className="entry" key={entry.id}><strong>{entry.owner}/{entry.repo}</strong><code>{entry.sha}</code>{(entry.verification.files || []).map((file) => <p key={file.filename}><code>{file.filename}</code> · {file.status} · patch {file.patchAvailable ? file.patchTruncated ? "truncated" : "available" : "unavailable"}</p>)}<p>{entry.verification.status} · checked {date(entry.verification.checkedAt)}</p></article>)}{!item.deployments.length && <p className="empty">No commits verified yet.</p>}<h3>CodeZero handoff</h3><p>Copy the evidence-linked prompt into CodeZero.</p><pre>{prompt}</pre><div className="actions"><button onClick={copy}>Copy prompt</button><button onClick={exportMarkdown}>Export Markdown</button></div></>;
}
function Recovery({ item, analysis, setDialog }) {
  const result = analysis?.recovery;
  return <><p className="aggregate-recovery">Overall recovery: <strong>{result?.classification || 'inconclusive'}</strong> · {result?.reason || 'No assessment'}</p>
    <div className="sectionhead"><h3>Recovery assessments</h3><button onClick={() => setDialog('recovery')}>+ Classify recovery</button></div>
    <p>Verification requires comparable baseline, degraded and post-fix evidence. Clock-aligned checks also require sustained observations after the fix.</p>
    {item.recovery.map((entry, index) => {
      const metric = result?.metrics[index];
      return <article className="entry" key={entry.id}>
        <strong>{entry.metric} <span className={entry.baselineWindow ? metric?.classification ?? entry.classification : entry.classification}>{entry.baselineWindow ? metric?.classification ?? entry.classification : 'Threshold ' + entry.classification}</span></strong>
        <p>{metric?.reason ?? entry.reason} · Threshold {entry.threshold} {entry.unit}</p>
        <small>{[entry.baselineWindow, entry.beforeWindow, entry.afterWindow || 'missing'].filter(Boolean).join(' → ')}</small>
        {metric?.counts && <small>{metric.counts.baseline} baseline · {metric.counts.degraded} degraded · {metric.counts.after} post-fix observations</small>}
      </article>;
    })}{!item.recovery.length && <p className="empty">No recovery assessments yet.</p>}</>;
}
function Overview({ items, openInvestigation, onCreate }) {
  const outcomes = items.flatMap((entry) => (entry.recovery || []).map((result) => ({ ...result, investigation: entry })));
  const stats = [
    ['Investigations', items.length],
    ['Open', items.filter((entry) => entry.status === 'open').length],
    ['Evidence records', items.reduce((sum, entry) => sum + entry.evidence.length, 0)],
    ['Recovery passes', outcomes.filter((entry) => entry.classification === 'pass').length]
  ];
  return <div className="overview"><div className="overview-heading"><div><h1>Operational overview</h1><p>Investigation activity and recovery evidence from this workspace.</p></div><button className="primary" onClick={onCreate}>+ New investigation</button></div>{items.length ? <><div className="overview-stats">{stats.map(([label, value]) => <div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div><div className="overview-sections"><section className="overview-section"><div className="sectionhead"><h2>Recently updated</h2><span>{items.length} total</span></div>{items.slice(0, 6).map((entry) => <button className="overview-row" key={entry._id} onClick={() => openInvestigation(entry._id)}><span><strong>{entry.title}</strong><small>{entry.service} · {entry.environment} · {date(entry.updatedAt)}</small></span><span className={'status '+entry.status}>{entry.status}</span></button>)}</section><section className="overview-section"><div className="sectionhead"><h2>Recovery outcomes</h2><span>{outcomes.length} assessments</span></div>{outcomes.length ? outcomes.slice(0, 6).map((entry) => <button className="overview-row" key={entry.id} onClick={() => openInvestigation(entry.investigation._id)}><span><strong>{entry.metric} · {entry.investigation.service}</strong><small>{entry.investigation.title}</small></span><span className={'outcome '+entry.classification}>{entry.classification}</span></button>) : <p className="overview-note">No recovery assessments yet. Open an investigation to classify measured recovery.</p>}<div className="coverage-note"><strong>Evidence coverage</strong><p>{items.filter((entry) => !entry.evidence.length).length} investigations have no evidence records.</p></div></section></div></> : <div className="overview-empty"><span aria-hidden="true">◎</span><h2>Start with an investigation</h2><p>Capture the incident, add observations with provenance, and track recovery in one place.</p><button className="primary" onClick={onCreate}>Create investigation</button></div>}</div>;
}
const chapters = [
  { title: 'Introduction', body: <><p>FixRelay keeps operational observations, provenance, unverified hypotheses, code references and recovery measurements together. The included scenarios are synthetic. There is no live Vörr connection.</p><p>Use the Investigations view to create a record, add observations and follow the evidence through code and recovery.</p></> },
  { title: 'Quick start', body: <><p>Run MongoDB, configure MONGODB_URI and MONGODB_TEST_URI in .env, then start the development server.</p><pre>npm.cmd ci{'\n'}npm.cmd run dev</pre><p>Open http://localhost:5173. The API health check is at http://localhost:3001/api/health.</p></> },
  { title: 'Architecture', body: <><p>The React workspace calls Express through /api. Express validates inputs with Zod, stores investigations in MongoDB and derives coverage, conflicts, recovery and handoff output. GitHub commit verification uses the public API.</p></> },
  { title: 'Investigation workflow', body: <><ol><li>Create an investigation with a title, service and environment.</li><li>Add typed observations with source, observed time, provenance and JSON payload.</li><li>Record working hypotheses separately from facts.</li><li>Review conflicts, verify commits and classify recovery.</li></ol></> },
  { title: 'Evidence validation', body: <><p>Metric conflicts require matching service, environment, name, unit and window with different values. Coverage shows missing evidence categories. Evidence IDs remain stable so handoffs can cite them.</p></> },
  { title: 'CodeZero handoff', body: <><p>The Code changes tab produces an evidence-linked prompt. Copy it into CodeZero or export Markdown. It separates observed facts, hypotheses, conflicts and missing information. It does not make a code change automatically.</p></> },
  { title: 'Recovery verification', body: <><p>Recovery compares a before and after value against a threshold. Missing after values, mismatched service or environment, and identical windows are inconclusive. A pass or fail is a deterministic threshold result, not proof of causation.</p></> },
  { title: 'API reference', body: <><p>All paths start with /api. Errors return an error object with code and message.</p><pre>GET /health{'\n'}GET, POST /investigations{'\n'}GET, PATCH /investigations/:id{'\n'}POST /investigations/:id/evidence{'\n'}POST /investigations/:id/hypotheses{'\n'}POST /investigations/:id/deployments{'\n'}POST /investigations/:id/recovery{'\n'}GET /investigations/:id/analysis{'\n'}GET /investigations/:id/intelligence{'\n'}GET /investigations/:id/graph{'\n'}GET /investigations/:id/handoff{'\n'}GET /investigations/:id/export?format=markdown</pre></> },
  { title: 'Synthetic benchmark', body: <BenchmarkSummary/> },
  { title: 'Open-set evaluation', body: <OpenSetBenchmark/> },
  { title: 'Incident intelligence evaluation', body: <IntelligenceBenchmark/> }
];
function Documentation({ chapter, setChapter }) { return <div className="docs"><nav className="docs-nav" aria-label="Documentation chapters"><div className="docs-nav-label">Contents</div>{chapters.map((entry, index) => <button type="button" key={entry.title} className={chapter === index ? "active" : ""} onClick={() => setChapter(index)}>{entry.title}</button>)}</nav><article className="docs-article">{chapter === 0 ? <><div className="docs-crumb">Documentation　/　Introduction</div><div className="docs-hero"><div><div className="docs-wordmark"><img src={logo} alt=""/>FixRelay</div><h1>From incident to resolution.</h1><p>Investigate software incidents, connect evidence to code, and verify recovery in one traceable workspace.</p><div className="docs-actions"><button className="primary" onClick={() => setChapter(1)}>Get started</button><button onClick={() => setChapter(2)}>Explore the architecture ↗</button></div></div><div className="docs-flow"><img src={processFlow} alt="Signal to evidence to code to recovery"/></div></div><section className="docs-process"><h2>How FixRelay works</h2><div><section><strong>Investigate</strong><p>Create an investigation, capture evidence, and understand the incident.</p></section><section><strong>Trace the evidence</strong><p>Link observations and hypotheses to a CodeZero handoff.</p></section><section><strong>Verify the fix</strong><p>Classify measured recovery and keep a clear audit trail.</p></section></div></section><p className="docs-disclaimer">The included scenarios are synthetic. There is no live Vörr connection.</p></> : <><div className="docs-crumb">Documentation　/　{chapters[chapter].title}</div><h1>{chapters[chapter].title}</h1>{chapters[chapter].body}</>}</article></div>; }
function Dialog({ name, item, close, submit }) {
  useEffect(() => {
    const previous = document.activeElement;
    const escape = (event) => { if (event.key === 'Escape') close(); };
    document.addEventListener('keydown', escape);
    document.querySelector('.dialog input, .dialog button')?.focus();
    return () => { document.removeEventListener('keydown', escape); previous?.focus(); };
  }, [close]);
  const id = item?._id;
  const paths = { create: '/investigations', edit: '/investigations/' + id, evidence: '/investigations/' + id + '/evidence', hypothesis: '/investigations/' + id + '/hypotheses', deployment: '/investigations/' + id + '/deployments', recovery: '/investigations/' + id + '/recovery' };
  const titles = { create: 'New investigation', edit: 'Edit investigation', evidence: 'Add evidence', hypothesis: 'Add hypothesis', deployment: 'Verify and add commit', recovery: 'Classify recovery' };
  function transform(data) {
    if (name === 'evidence') return { ...data, observedAt: new Date(data.observedAt).toISOString(), payload: JSON.parse(data.payload) };
    if (name === 'hypothesis') return { ...data, supportingEvidenceIds: data.supportingEvidenceIds ? data.supportingEvidenceIds.split(',').map((id) => id.trim()).filter(Boolean) : [], contradictingEvidenceIds: data.contradictingEvidenceIds ? data.contradictingEvidenceIds.split(',').map((id) => id.trim()).filter(Boolean) : [] };
    if (name === 'recovery') return { ...data, baselineWindow: data.baselineWindow.trim() || undefined, before: data.before ? Number(data.before) : undefined, after: data.after ? Number(data.after) : undefined, threshold: Number(data.threshold), evidenceIds: data.evidenceIds ? data.evidenceIds.split(',').map((id) => id.trim()).filter(Boolean) : [] };
    return data;
  }
  return <div className="backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}><div className="dialog" role="dialog" aria-modal="true" aria-label={titles[name]}><div className="dialoghead"><h2>{titles[name]}</h2><button onClick={close} aria-label="Close dialog">×</button></div><form onSubmit={(event) => submit(event, paths[name], transform, name === 'edit' ? 'PATCH' : 'POST')}>
    {['create', 'edit'].includes(name) && <><Field label="Title" name="title" placeholder="Incident title" defaultValue={name === 'edit' ? item.title : ''} required/><Field label="Service" name="service" placeholder="Service" defaultValue={name === 'edit' ? item.service : ''} required/><Field label="Environment" name="environment" placeholder="Environment" defaultValue={name === 'edit' ? item.environment : ''} required/><label className="field"><span>Summary</span><textarea name="summary" defaultValue={name === 'edit' ? item.summary : ''}/></label><label className="field"><span>Status</span><select name="status" defaultValue={name === 'edit' ? item.status : 'open'}><option>open</option><option>monitoring</option><option>resolved</option></select></label></>}
    {name === 'evidence' && <><label className="field"><span>Type</span><select name="type"><option>metric</option><option>log</option><option>trace</option><option>deploy</option><option>note</option></select></label><Field label="Source" name="source" placeholder="Source" required/><Field label="Service" name="service" defaultValue={item.service} required/><Field label="Environment" name="environment" defaultValue={item.environment} required/><Field label="Observed at" name="observedAt" type="datetime-local" required/><Field label="Provenance" name="provenance" placeholder="Provenance URL or note" required/><label className="field"><span>Payload (JSON object)</span><textarea name="payload" defaultValue='{"name":"error_rate","value":5,"unit":"%","window":"10m"}' required/></label></>}
    {name === 'hypothesis' && <><Field label="Working hypothesis" name="text" required/><Field label="Rationale" name="rationale"/><Field label="Category" name="category"/><Field label="Service" name="service" defaultValue={item.service}/><Field label="Environment" name="environment" defaultValue={item.environment}/><Field label="Supporting evidence IDs (comma separated)" name="supportingEvidenceIds"/><Field label="Contradicting evidence IDs (comma separated)" name="contradictingEvidenceIds"/></>}
    {name === 'deployment' && <><Field label="GitHub owner" name="owner" required/><Field label="Repository" name="repo" required/><Field label="Full 40-character commit SHA" name="sha" pattern="[a-fA-F0-9]{40}" required/></>}
    {name === 'recovery' && <><Field label="Service" name="service" defaultValue={item.service} required/><Field label="Environment" name="environment" defaultValue={item.environment} required/><Field label="Metric" name="metric" required/><Field label="Unit" name="unit" required/><Field label="Before" name="before" type="number" step="any"/><Field label="After" name="after" type="number" step="any"/><Field label="Threshold" name="threshold" type="number" step="any" required/><label className="field"><span>Direction</span><select name="direction"><option value="below">At or below</option><option value="above">At or above</option></select></label><Field label="Baseline window (for statistical verification)" name="baselineWindow"/><Field label="Before window" name="beforeWindow" required/><Field label="After window" name="afterWindow"/><Field label="Window evidence IDs (comma separated)" name="evidenceIds"/></>}
    <div className="actions"><button type="button" onClick={close}>Cancel</button><button className="primary">{name === 'create' ? 'Create investigation' : name === 'edit' ? 'Save changes' : titles[name]}</button></div></form></div></div>;
}

createRoot(document.getElementById('root')).render(<App/>);


