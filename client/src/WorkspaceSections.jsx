import React, { useEffect, useRef, useState } from 'react';
import EvidenceRecommendations from './EvidenceRecommendations.jsx';

export async function api(path, options = {}) {
  const response = await fetch('/api' + path, { headers: { 'Content-Type': 'application/json' }, ...options });
  const body = response.headers.get('content-type')?.includes('json') ? await response.json() : await response.text();
  if (!response.ok) throw new Error(body.error?.message || 'Request failed: ' + response.status);
  return body;
}

export const date = (value) => value ? new Date(value).toLocaleString() : '—';

function Field({ label, ...props }) { return <label className="field"><span>{label}</span><input {...props}/></label>; }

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
export function Evidence({ item, setDialog }) { return <><Intelligence item={item}/><div className="sectionhead"><h3>Evidence timeline</h3><button onClick={() => setDialog('evidence')}>+ Add evidence</button></div><p>Observed facts retain source and provenance. Hypotheses remain unverified.</p>{item.evidence.map((entry) => <article className="entry" key={entry.id} id={'observation-' + entry.id} tabIndex={-1}><strong>{entry.type.toUpperCase()} · {entry.source}</strong><small>{date(entry.observedAt)} · {entry.service} / {entry.environment}</small><code>{entry.id}</code><pre>{JSON.stringify(entry.payload, null, 2)}</pre><small>Provenance: {entry.provenance}</small></article>)}{!item.evidence.length && <p className="empty">No evidence recorded yet.</p>}<div className="sectionhead"><h3>Unverified hypotheses</h3><button onClick={() => setDialog('hypothesis')}>+ Add hypothesis</button></div>{item.hypotheses.map((entry) => <p className="entry" key={entry.id}>{entry.text}</p>)}{!item.hypotheses.length && <p className="empty">No hypotheses recorded.</p>}</>; }
export function CodeChanges({ item, prompt, setDialog, setNotice, setError }) {
  async function copy() { try { await navigator.clipboard.writeText(prompt); setNotice('Prompt copied'); } catch (cause) { setError(cause.message); } }
  async function exportMarkdown() { try { const markdown = await api('/investigations/' + item._id + '/export?format=markdown'); const url = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown' })); const link = document.createElement('a'); link.href = url; link.download = 'fixrelay-handoff.md'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); setNotice('Markdown exported'); } catch (cause) { setError(cause.message); } }
  return <><div className="sectionhead"><h3>Verified commits</h3><button onClick={() => setDialog('deployment')}>+ Verify commit</button></div>{item.deployments.map((entry) => <article className="entry" key={entry.id}><strong>{entry.owner}/{entry.repo}</strong><code>{entry.sha}</code>{(entry.verification.files || []).map((file) => <p key={file.filename}><code>{file.filename}</code> · {file.status} · patch {file.patchAvailable ? file.patchTruncated ? "truncated" : "available" : "unavailable"}</p>)}<p>{entry.verification.status} · checked {date(entry.verification.checkedAt)}</p></article>)}{!item.deployments.length && <p className="empty">No commits verified yet.</p>}<h3>CodeZero handoff</h3><p>Copy the evidence-linked prompt into CodeZero.</p><pre>{prompt}</pre><div className="actions"><button onClick={copy}>Copy prompt</button><button onClick={exportMarkdown}>Export Markdown</button></div></>;
}
export function Recovery({ item, analysis, setDialog }) {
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
export function Overview({ items, openInvestigation, onCreate }) {
  const outcomes = items.flatMap((entry) => (entry.recovery || []).map((result) => ({ ...result, investigation: entry })));
  const stats = [
    ['Investigations', items.length],
    ['Open', items.filter((entry) => entry.status === 'open').length],
    ['Evidence records', items.reduce((sum, entry) => sum + entry.evidence.length, 0)],
    ['Recovery passes', outcomes.filter((entry) => entry.classification === 'pass').length]
  ];
  return <div className="overview"><div className="overview-heading"><div><h1>Operational overview</h1><p>Investigation activity and recovery evidence from this workspace.</p></div><button className="primary" onClick={onCreate}>+ New investigation</button></div>{items.length ? <><div className="overview-stats">{stats.map(([label, value]) => <div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div><div className="overview-sections"><section className="overview-section"><div className="sectionhead"><h2>Recently updated</h2><span>{items.length} total</span></div>{items.slice(0, 6).map((entry) => <button className="overview-row" key={entry._id} onClick={() => openInvestigation(entry._id)}><span><strong>{entry.title}</strong><small>{entry.service} · {entry.environment} · {date(entry.updatedAt)}</small></span><span className={'status '+entry.status}>{entry.status}</span></button>)}</section><section className="overview-section"><div className="sectionhead"><h2>Recovery outcomes</h2><span>{outcomes.length} assessments</span></div>{outcomes.length ? outcomes.slice(0, 6).map((entry) => <button className="overview-row" key={entry.id} onClick={() => openInvestigation(entry.investigation._id)}><span><strong>{entry.metric} · {entry.investigation.service}</strong><small>{entry.investigation.title}</small></span><span className={'outcome '+entry.classification}>{entry.classification}</span></button>) : <p className="overview-note">No recovery assessments yet. Open an investigation to classify measured recovery.</p>}<div className="coverage-note"><strong>Evidence coverage</strong><p>{items.filter((entry) => !entry.evidence.length).length} investigations have no evidence records.</p></div></section></div></> : <div className="overview-empty"><span aria-hidden="true">◎</span><h2>Start with an investigation</h2><p>Capture the incident, add observations with provenance, and track recovery in one place.</p><button className="primary" onClick={onCreate}>Create investigation</button></div>}</div>;
}
export function Dialog({ name, item, close, submit, error, saving }) {
  const dialog = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    const keyboard = (event) => {
      if (event.key === 'Escape') close();
      if (event.key !== 'Tab') return;
      const controls = [...dialog.current.querySelectorAll('button:not([disabled]), input, textarea, select')];
      if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls.at(-1)?.focus(); }
      if (!event.shiftKey && document.activeElement === controls.at(-1)) { event.preventDefault(); controls[0]?.focus(); }
    };
    document.addEventListener('keydown', keyboard);
    (dialog.current.querySelector('input') ?? dialog.current.querySelector('button'))?.focus();
    return () => { document.removeEventListener('keydown', keyboard); previous?.focus(); };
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
  return <div className="backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}><div className="dialog" role="dialog" aria-modal="true" aria-label={titles[name]} ref={dialog}><div className="dialoghead"><h2>{titles[name]}</h2><button onClick={close} aria-label="Close dialog">×</button></div>{error && <p role="alert" className="form-error">{error}</p>}<form onSubmit={(event) => submit(event, paths[name], transform, name === 'edit' ? 'PATCH' : 'POST')}>
    {['create', 'edit'].includes(name) && <><Field label="Title" name="title" placeholder="Incident title" defaultValue={name === 'edit' ? item.title : ''} required/><Field label="Service" name="service" placeholder="Service" defaultValue={name === 'edit' ? item.service : ''} required/><Field label="Environment" name="environment" placeholder="Environment" defaultValue={name === 'edit' ? item.environment : ''} required/><label className="field"><span>Summary</span><textarea name="summary" defaultValue={name === 'edit' ? item.summary : ''}/></label><label className="field"><span>Status</span><select name="status" defaultValue={name === 'edit' ? item.status : 'open'}><option>open</option><option>monitoring</option><option>resolved</option></select></label></>}
    {name === 'evidence' && <><label className="field"><span>Type</span><select name="type"><option>metric</option><option>log</option><option>trace</option><option>deploy</option><option>note</option></select></label><Field label="Source" name="source" placeholder="Source" required/><Field label="Service" name="service" defaultValue={item.service} required/><Field label="Environment" name="environment" defaultValue={item.environment} required/><Field label="Observed at" name="observedAt" type="datetime-local" required/><Field label="Provenance" name="provenance" placeholder="Provenance URL or note" required/><label className="field"><span>Payload (JSON object)</span><textarea name="payload" defaultValue='{"name":"error_rate","value":5,"unit":"%","window":"10m"}' required/></label></>}
    {name === 'hypothesis' && <><Field label="Working hypothesis" name="text" required/><Field label="Rationale" name="rationale"/><Field label="Category" name="category"/><Field label="Service" name="service" defaultValue={item.service}/><Field label="Environment" name="environment" defaultValue={item.environment}/><Field label="Supporting evidence IDs (comma separated)" name="supportingEvidenceIds"/><Field label="Contradicting evidence IDs (comma separated)" name="contradictingEvidenceIds"/></>}
    {name === 'deployment' && <><Field label="GitHub owner" name="owner" required/><Field label="Repository" name="repo" required/><Field label="Full 40-character commit SHA" name="sha" pattern="[a-fA-F0-9]{40}" required/></>}
    {name === 'recovery' && <><Field label="Service" name="service" defaultValue={item.service} required/><Field label="Environment" name="environment" defaultValue={item.environment} required/><Field label="Metric" name="metric" required/><Field label="Unit" name="unit" required/><Field label="Before" name="before" type="number" step="any"/><Field label="After" name="after" type="number" step="any"/><Field label="Threshold" name="threshold" type="number" step="any" required/><label className="field"><span>Direction</span><select name="direction"><option value="below">At or below</option><option value="above">At or above</option></select></label><Field label="Baseline window (for statistical verification)" name="baselineWindow"/><Field label="Before window" name="beforeWindow" required/><Field label="After window" name="afterWindow"/><Field label="Window evidence IDs (comma separated)" name="evidenceIds"/></>}
    <div className="actions"><button type="button" onClick={close}>Cancel</button><button className="primary" disabled={saving}>{name === 'create' ? 'Create investigation' : name === 'edit' ? 'Save changes' : titles[name]}</button></div></form></div></div>;
}
