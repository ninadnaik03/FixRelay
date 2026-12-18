import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

async function api(path, options) {
  const response = await fetch(`/api${path}`, { headers: { 'Content-Type': 'application/json' }, ...options });
  const body = response.headers.get('content-type')?.includes('json') ? await response.json() : await response.text();
  if (!response.ok) throw new Error(body.error?.message || `Request failed: ${response.status}`);
  return body;
}

function App() {
  const [items, setItems] = useState([]);
  const [item, setItem] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [prompt, setPrompt] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');

  async function load(id) {
    try {
      setError('');
      setItems(await api('/investigations'));
      if (id) {
        const [detail, result, handoff] = await Promise.all([api(`/investigations/${id}`), api(`/investigations/${id}/analysis`), api(`/investigations/${id}/handoff`)]);
        setItem(detail); setAnalysis(result); setPrompt(handoff.prompt);
        history.replaceState({}, '', `#${id}`);
      }
    } catch (cause) { setError(cause.message); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(location.hash.slice(1)); }, []);

  async function submit(event, path, transform = (data) => data) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      const data = transform(Object.fromEntries(new FormData(form)));
      const result = await api(path, { method: 'POST', body: JSON.stringify(data) });
      await load(item?._id || result._id);
      form.reset();
    } catch (cause) { setError(cause.message); }
  }

  const shown = items.filter((entry) => `${entry.title} ${entry.service} ${entry.environment}`.toLowerCase().includes(filter.toLowerCase()));
  return <div className="layout"><aside><div className="brand"><span>F</span><div>FixRelay<small>INCIDENT INTELLIGENCE</small></div></div><nav><a href="#overview">Overview</a><a href="#investigations">Investigations</a></nav><footer>Incident → Code → Recovery</footer></aside><main><header><div><label>OPERATIONS / FIXRELAY</label><h1>Incident workspace</h1><p>Trace observations to code and measure recovery with explicit evidence.</p></div><em>● LOCAL WORKSPACE</em></header>{error && <div className="error" role="alert">{error} <button onClick={() => setError('')}>Dismiss</button></div>}{loading ? <p>Loading…</p> : <><section className="stats" id="overview"><div><small>INVESTIGATIONS</small><b>{items.length}</b></div><div><small>OPEN</small><b>{items.filter((entry) => entry.status === 'open').length}</b></div><div><small>EVIDENCE RECORDS</small><b>{items.reduce((sum, entry) => sum + entry.evidence.length, 0)}</b></div><div><small>RECOVERY PASSES</small><b>{items.reduce((sum, entry) => sum + entry.recovery.filter((r) => r.classification === 'pass').length, 0)}</b></div></section><div className="columns" id="investigations"><section className="panel"><div className="panelhead"><h2>Investigations</h2><small>{shown.length} records</small></div><input placeholder="Search incidents" value={filter} onChange={(event) => setFilter(event.target.value)}/><div className="list">{shown.length ? shown.map((entry) => <button className={item?._id === entry._id ? 'chosen' : ''} key={entry._id} onClick={() => load(entry._id)}><strong>{entry.title}</strong><small>{entry.service} · {entry.environment}</small><span>{entry.synthetic ? 'SYNTHETIC · ' : ''}{entry.status}</span></button>) : <p className="empty">No investigations yet.</p>}</div><form onSubmit={(event) => submit(event, '/investigations')}><h3>New investigation</h3><input name="title" placeholder="Incident title" required/><div className="row"><input name="service" placeholder="Service" required/><input name="environment" placeholder="Environment" required/></div><button className="primary">Create investigation</button></form></section><section className="panel detail">{!item ? <div className="empty large"><h2>Evidence with a clear trail</h2><p>Select or create an investigation to begin.</p></div> : <><div className="panelhead"><div><label>INVESTIGATION WORKSPACE</label><h2>{item.title}</h2><small>{item.service} / {item.environment}</small></div><span className="badge">{item.synthetic ? 'SYNTHETIC' : item.status}</span></div><div className="tabs"><a href="#evidence">Evidence</a><a href="#deployments">Deployments</a><a href="#recovery">Recovery</a><a href="#handoff">Handoff</a></div><div className="scroll"><div className="stats mini"><div><b>{item.evidence.length}</b><small>observations</small></div><div><b>{analysis?.coverage.missing.length}</b><small>coverage gaps</small></div><div><b>{analysis?.conflicts.length}</b><small>conflicts</small></div></div><section id="evidence"><h3>Evidence timeline</h3><p className="muted">Observed facts retain source and provenance. Hypotheses are unverified.</p>{item.evidence.map((entry) => <article className="entry" key={entry.id}><strong>{entry.type.toUpperCase()} · {entry.source}</strong><small>{new Date(entry.observedAt).toLocaleString()}</small><code>{entry.id}</code><p>{JSON.stringify(entry.payload)}</p><small>{entry.service} / {entry.environment} · {entry.provenance}</small></article>)}{!item.evidence.length && <p className="empty">No evidence entered.</p>}<form onSubmit={(event) => submit(event, `/investigations/${item._id}/evidence`, (data) => ({ ...data, observedAt: new Date(data.observedAt).toISOString(), payload: JSON.parse(data.payload) }))}><h4>Add observation</h4><div className="row"><select name="type"><option>metric</option><option>log</option><option>trace</option><option>deploy</option><option>note</option></select><input name="source" placeholder="Source" required/></div><div className="row"><input name="service" defaultValue={item.service} required/><input name="environment" defaultValue={item.environment} required/></div><div className="row"><input name="observedAt" type="datetime-local" required/><input name="provenance" placeholder="Provenance URL or note" required/></div><textarea name="payload" defaultValue='{"name":"error_rate","value":5,"unit":"%","window":"10m"}' required/><button className="primary">Add evidence</button></form><h3>Unverified hypotheses</h3>{item.hypotheses.map((entry) => <p className="note" key={entry.id}>{entry.text}</p>)}<form onSubmit={(event) => submit(event, `/investigations/${item._id}/hypotheses`)}><input name="text" placeholder="Working hypothesis" required/><button>Add hypothesis</button></form><h3>Coverage and conflicts</h3><p>Missing: {analysis?.coverage.missing.join(', ') || 'none'}</p>{analysis?.conflicts.map((entry) => <p className="conflict" key={entry.evidenceIds.join()}>{entry.reason} ({entry.evidenceIds.join(', ')})</p>)}</section><section id="deployments"><h3>Deployments and commits</h3>{item.deployments.map((entry) => <article className="entry" key={entry.id}><strong>{entry.owner}/{entry.repo}</strong><code>{entry.sha}</code><p>{entry.verification.status} · checked {entry.verification.checkedAt}</p></article>)}<form onSubmit={(event) => submit(event, `/investigations/${item._id}/deployments`)}><div className="row"><input name="owner" placeholder="GitHub owner" required/><input name="repo" placeholder="Repository" required/></div><input name="sha" placeholder="Full 40-character commit SHA" required/><button className="primary">Verify and add commit</button></form></section><section id="recovery"><h3>Recovery assessment</h3><p className="muted">A result requires comparable service, environment, metric, unit and windows.</p>{item.recovery.map((entry) => <article className="entry" key={entry.id}><strong>{entry.metric}</strong><span className={entry.classification}>{entry.classification}</span><div className="bar"><i style={{ width: `${Math.min(100, Math.max(0, entry.before))}%` }}/><i style={{ width: `${Math.min(100, Math.max(0, entry.after || 0))}%` }}/></div><p>{entry.before} → {entry.after ?? 'missing'} {entry.unit} · {entry.reason}</p></article>)}<form onSubmit={(event) => submit(event, `/investigations/${item._id}/recovery`, (data) => ({ ...data, before: Number(data.before), after: data.after ? Number(data.after) : undefined, threshold: Number(data.threshold) }))}><div className="row"><input name="service" defaultValue={item.service} required/><input name="environment" defaultValue={item.environment} required/></div><div className="row"><input name="metric" placeholder="Metric" required/><input name="unit" placeholder="Unit" required/></div><div className="row"><input name="before" type="number" step="any" placeholder="Before" required/><input name="after" type="number" step="any" placeholder="After"/></div><div className="row"><input name="threshold" type="number" step="any" placeholder="Threshold" required/><select name="direction"><option value="below">At or below</option><option value="above">At or above</option></select></div><div className="row"><input name="beforeWindow" placeholder="Before window" required/><input name="afterWindow" placeholder="After window"/></div><button className="primary">Classify recovery</button></form></section><section id="handoff"><h3>Code investigation handoff</h3><p className="muted">Copy the evidence-linked prompt into CodeZero.</p><pre>{prompt}</pre><div className="row"><button onClick={() => navigator.clipboard.writeText(prompt)}>Copy prompt</button><button onClick={async () => { const markdown = await api(`/investigations/${item._id}/export?format=markdown`); const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown' })); link.download = 'fixrelay-handoff.md'; link.click(); URL.revokeObjectURL(link.href); }}>Export Markdown</button></div></section></div></>}</section></div></>}</main></div>;
}

createRoot(document.getElementById('root')).render(<App/>);
