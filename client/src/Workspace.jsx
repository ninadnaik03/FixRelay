import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from './Icons.jsx';
import Replay from './Replay.jsx';
import TelemetryChart, { metricValue } from './TelemetryChart.jsx';
import { api, date, Dialog, Overview, Evidence, CodeChanges, Recovery } from './WorkspaceSections.jsx';

const tabs = ['Overview', 'Evidence', 'Code changes', 'Recovery', 'Replay'];
const listPath = '#/workspace';
const investigationPath = (id) => listPath + '/' + id;
const time = (entry) => Date.parse(entry.eventTime || entry.observedAt || entry.verification?.checkedAt || entry.assessedAt || entry.addedAt);
const shortTime = (value) => new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const evidenceIcon = { metric: 'activity', log: 'log', deploy: 'code', trace: 'arrow', note: 'log' };
function evidenceTitle(entry) {
  return entry.payload?.message || (entry.type === 'deploy' ? (entry.payload?.action === 'rollback' ? 'Rollback observed' : 'Deployment observed') :
    entry.type === 'metric' ? (entry.payload?.name || 'Metric').replaceAll('_', ' ') + ' recorded' : entry.type[0].toUpperCase() + entry.type.slice(1) + ' recorded');
}

function seriesFor(item) {
  const groups = new Map();
  for (const record of item.evidence) {
    const p = record.payload;
    if (record.type !== 'metric' || record.service !== item.service || record.environment !== item.environment ||
      !Number.isFinite(p?.value) || !Number.isFinite(time(record))) continue;
    const key = JSON.stringify([p.name, p.unit, record.source]);
    const group = groups.get(key) ?? { key, name: p.name || 'Metric', unit: p.unit, source: record.source, points: [] };
    group.points.push({ time: time(record), value: p.value, id: record.id });
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => ({ ...group, points: group.points.toSorted((a, b) => a.time - b.time) }))
    .sort((a, b) => Number(b.points.length >= 2) - Number(a.points.length >= 2) || Number(/latency/i.test(b.name)) - Number(/latency/i.test(a.name)) || b.points.length - a.points.length);
}

function InvestigationDashboard({ item, analysis, intelligence, loadError, openEvidence, selectTab, openEdit }) {
  const [choice, setChoice] = useState('');
  const [range, setRange] = useState('all');
  const groups = seriesFor(item), series = groups.find(({ key }) => key === choice) ?? groups[0];
  const last = series?.points.at(-1), points = series?.points.filter((p) => range === 'all' || p.time >= last.time - Number(range) * 60000) ?? [];
  const outcome = analysis?.recovery;
  const passed = outcome?.classification === 'pass' && outcome.verified;
  const states = { pass: passed ? 'Passed' : 'Threshold pass', fail: 'Failed', partial: 'Partial', inconclusive: 'Inconclusive' };
  const recovery = item.recovery.length ? states[outcome?.classification] || 'Inconclusive' : 'Not assessed';
  const rollback = item.evidence.filter((e) => e.type === 'deploy' && e.payload?.action === 'rollback' && Number.isFinite(time(e))).sort((a, b) => time(b) - time(a))[0];
  const marker = rollback ? { time: time(rollback), label: 'Rollback', recovered: passed } : undefined;
  const evidenceById = new Map(item.evidence.map((e) => [e.id, e]));
  const ranked = intelligence?.hypotheses;
  const candidate = ranked?.ranked[0];
  const candidateIds = candidate?.contributions.flatMap((part) => part.evidenceIds) ?? [];
  const unexplainedIds = ranked?.unknown?.evidenceIds ?? [];
  const ids = [...new Set(ranked?.abstain && unexplainedIds.length ? unexplainedIds : candidateIds)];
  const references = ids.map((id) => evidenceById.get(id)).filter(Boolean).slice(0, 3);
  const peak = series?.points.reduce((high, point) => point.value > high.value ? point : high, series.points[0]);
  const events = item.evidence.filter((record) => Number.isFinite(time(record)) && (record.type !== 'metric' || record.id === peak?.id || record.id === last?.id))
    .map((e) => ({ id: e.id, time: time(e), title: e.id === peak?.id ? 'Peak ' + series.name.replaceAll('_', ' ') + ' · ' + metricValue(peak.value, series.unit) : evidenceTitle(e), source: e.source, icon: evidenceIcon[e.type], evidence: true }));
  for (const commit of item.deployments) if (Number.isFinite(time(commit))) events.push({ id: commit.id, time: time(commit), title: commit.verification?.status === 'verified' ? 'Commit verified' : 'Commit check recorded', source: 'GitHub', icon: 'code' });
  const assessment = item.recovery.at(-1);
  if (assessment && Number.isFinite(time(assessment))) events.push({ id: assessment.id, time: time(assessment), title: passed ? 'Recovery verified' : 'Recovery assessment recorded', source: assessment.metric, icon: passed ? 'check' : 'activity' });
  const timeline = events.sort((a, b) => a.time - b.time).slice(-6);
  const info = [
    [series ? series.name.replaceAll('_', ' ') : 'Latest metric', metricValue(last?.value, series?.unit)],
    [/latency/i.test(series?.name || '') ? 'Peak latency' : 'Peak observed value', metricValue(points.length ? Math.max(...points.map((p) => p.value)) : null, series?.unit)],
    ['Evidence', item.evidence.length + (item.evidence.length === 1 ? ' record' : ' records')], ['Recovery', recovery],
  ];
  return <>
    <dl className="investigation-metrics">{info.map(([label, value], i) => <div key={label}><dt>{label}</dt><dd className={i === 3 && passed ? 'pass' : ''}>{i === 3 && passed && <Icon name="check" size={25}/>} {value}</dd></div>)}</dl>
    <div className="investigation-panels">
      <section className="workspace-panel chart-panel">
        <div className="feature-head"><h2>{series ? (/latency/i.test(series.name) ? 'Latency over time' : series.name.replaceAll('_', ' ') + ' over time') : 'Telemetry over time'}</h2>
          {series && <select aria-label="Telemetry time range" value={range} onChange={(event) => setRange(event.target.value)}><option value="all">All recorded time</option><option value="30">Last 30 min</option><option value="60">Last hour</option></select>}</div>
        {groups.length > 1 && <label className="field metric-choice"><span>Recorded series</span><select value={series.key} onChange={(event) => setChoice(event.target.value)}>{groups.map((g) => <option key={g.key} value={g.key}>{g.name} · {g.source}</option>)}</select></label>}
        <TelemetryChart key={series?.key} points={points} unit={series?.unit} title={series?.name || 'Recorded telemetry'} marker={marker}/>
        {series && <small className="muted">Source · {series.source}</small>}
      </section>
      <section className="workspace-panel diagnosis-panel"><h2><Icon name="cube"/>Diagnosis</h2>
        <h3>{ranked ? ranked.abstain ? 'Diagnosis withheld' : candidate?.text || 'Unresolved' : loadError ? 'Diagnosis unavailable' : 'Loading diagnosis…'}</h3>
        <p>{ranked?.reason || (loadError ? 'The diagnosis service could not be reached.' : '')}</p>
        {references.map((entry) => <button className="evidence-link" type="button" key={entry.id} onClick={() => openEvidence(entry.id)}><Icon name={evidenceIcon[entry.type]}/><span>{evidenceTitle(entry)}</span><Icon name="chevron" size={17}/></button>)}
        <button type="button" className="text-link" onClick={() => selectTab('Evidence')}>Review evidence <Icon name="arrow" size={18}/></button>
      </section>
    </div>
    <section className="workspace-panel timeline-panel"><div className="feature-head"><h2>Incident timeline</h2><button className="text-link" onClick={() => selectTab('Replay')}>View replay <Icon name="arrow" size={18}/></button></div>
      {timeline.length ? <ol>{timeline.map((row) => <li key={row.id}><time dateTime={new Date(row.time).toISOString()}>{shortTime(row.time)}</time><Icon name={row.icon} size={19}/>
        {row.evidence ? <button className="timeline-link" onClick={() => openEvidence(row.id)}>{row.title}</button> : <span>{row.title}</span>}<small>{row.source}</small></li>)}</ol> : <p className="empty">No timestamped events have been recorded.</p>}
    </section>
    <details className="investigation-notes"><summary>Summary, coverage and conflicts</summary><p>{item.summary || 'No summary added yet.'}</p>
      <p>Missing evidence categories: {analysis?.coverage.missing.join(', ') || 'none'}</p><button onClick={openEdit}>Edit investigation</button></details>
    {analysis?.conflicts.map((entry) => <p className="conflict" key={entry.evidenceIds.join()}>{entry.reason} ({entry.evidenceIds.join(', ')})</p>)}
  </>;
}

function InvestigationList({ items, loading, error, onCreate }) {
  const [query, search] = useState(''), [status, filter] = useState('all');
  const shown = items.filter((row) => (status === 'all' || row.status === status) &&
    [row.title, row.service, row.environment].join(' ').toLowerCase().includes(query.toLowerCase().trim()));
  return <section className="workspace-list-page" aria-label="Investigation list">
    <div className="titlebar"><div><h1>Investigations</h1><p>Observations, code changes and recovery assessments in this workspace.</p></div>
      <button className="primary" onClick={onCreate}><Icon name="plus"/>New investigation</button></div>
    <div className="workspace-panel">
      <div className="feature-head"><h2>All investigations</h2><a className="text-link" href="#/workspace/overview">Operational overview <Icon name="arrow" size={17}/></a></div>
      <div className="filters"><input aria-label="Search investigations" placeholder="Search investigations" value={query} onChange={(e) => search(e.target.value)}/>
        <select aria-label="Filter status" value={status} onChange={(e) => filter(e.target.value)}><option value="all">All statuses</option><option value="open">Open</option><option value="monitoring">Monitoring</option><option value="resolved">Resolved</option></select></div>
      <div className="list">{shown.map((entry) => <a href={investigationPath(entry._id)} key={entry._id}><div><strong>{entry.title}</strong><span className="status">{entry.status}</span></div>
        <small>{entry.service} · {entry.environment} · {date(entry.updatedAt)}</small></a>)}
        {loading && <p role="status">Loading investigations…</p>}
        {!loading && !error && !shown.length && <p className="empty">{items.length ? 'No investigations match these filters.' : 'No investigations yet. Create one to begin.'}</p>}
      </div>
    </div>
  </section>;
}

export default function Workspace({ section }) {
  const id = section && section !== 'overview' ? section : '';
  const [items, setItems] = useState([]), [result, setResult] = useState(null), [intelligence, setIntelligence] = useState(null);
  const [tab, setTab] = useState('Overview'), [record, reveal] = useState('');
  const [dialog, setDialog] = useState(''), [error, setError] = useState(''), [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false), [notice, setNotice] = useState(''), [loading, setLoading] = useState(true);
  const [intelFailed, setIntelFailed] = useState(false), [revision, retrigger] = useState(0);
  const item = result?.detail?._id === id ? result.detail : null;
  const closeDialog = useCallback(() => { setDialog(''); setFormError(''); }, []);
  const openDialog = (name) => { setFormError(''); setDialog(name); };
  const selected = useRef(id);
  useEffect(() => {
    selected.current = id;
    setTab('Overview'); reveal(''); setNotice('');
  }, [id]);
  useEffect(() => {
    const controller = new AbortController(), options = { signal: controller.signal };
    setError(''); setLoading(true);
    if (!id) {
      api('/investigations', options).then(setItems).catch((cause) => { if (!controller.signal.aborted) setError(cause.message); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    } else {
      Promise.all([api('/investigations/' + id, options), api('/investigations/' + id + '/analysis', options), api('/investigations/' + id + '/handoff', options)])
        .then(([detail, analysis, handoff]) => { if (!controller.signal.aborted) setResult({ detail, analysis, prompt: handoff.prompt }); })
        .catch((cause) => { if (!controller.signal.aborted) setError(cause.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
      setIntelFailed(false);
      api('/investigations/' + id + '/intelligence', options).then((value) => {
        if (!controller.signal.aborted) setIntelligence({ id, value });
      }).catch(() => { if (!controller.signal.aborted) setIntelFailed(true); });
    }
    return () => controller.abort();
  }, [id, revision]);
  useEffect(() => {
    if (tab !== 'Evidence' || !record) return;
    document.getElementById('observation-' + record)?.focus();
    reveal('');
  }, [tab, record]);
  async function submit(event, path, transform, method) {
    event.preventDefault();
    if (saving) return;
    setSaving(true); setFormError('');
    try {
      const response = await api(path, { method, body: JSON.stringify(transform(Object.fromEntries(new FormData(event.currentTarget)))) });
      if (path === '/investigations') location.hash = investigationPath(response._id);
      else if (selected.current === id) retrigger((n) => n + 1);
      closeDialog();
      setNotice('Saved successfully');
    } catch (cause) { setFormError(cause.message); } finally { setSaving(false); }
  }
  async function exportMarkdown() {
    try {
      const content = await api('/investigations/' + id + '/export?format=markdown');
      const href = URL.createObjectURL(new Blob([content], { type: 'text/markdown' }));
      const link = document.createElement('a'); link.href = href; link.download = 'fixrelay-handoff.md'; link.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
      setNotice('Markdown exported');
    } catch (cause) { setError(cause.message); }
  }
  const errorBlock = error && <div className="alert" role="alert"><span>{error}</span><button onClick={() => retrigger((n) => n + 1)}>Retry</button></div>;
  const analysis = item && result.analysis;
  function switchTab(event) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const buttons = [...event.currentTarget.querySelectorAll('[role="tab"]')].filter((button) => button.offsetWidth > 0);
    const index = buttons.indexOf(event.target);
    if (index < 0) return;
    const next = { Home: 0, End: buttons.length - 1, ArrowLeft: (index - 1 + buttons.length) % buttons.length, ArrowRight: (index + 1) % buttons.length }[event.key];
    event.preventDefault();
    buttons[next].focus(); buttons[next].click();
  }
  const selectTab = (name) => { setTab(name); };
  const openEvidence = (evidenceId) => { reveal(evidenceId); selectTab('Evidence'); };
  return <>
    <main id="main" className="main workspace-main" inert={!!dialog}>
      {errorBlock}
      {notice && <div className="notice" role="status"><span>{notice}</span><button onClick={() => setNotice('')}>Dismiss</button></div>}
      {id ? item ? <section className="detail" aria-label="Investigation detail">
        <nav className="breadcrumbs" aria-label="Breadcrumb"><a href={listPath}>Investigations</a><span aria-hidden="true">/</span><span>{item.service}</span></nav>
        <div className="detailhead"><div><div className="incident-title"><h1>{item.title}</h1>{item.synthetic && <span className="synthetic-tag">Synthetic</span>}</div><p>{item.service} <span>/</span> {item.environment}</p></div>
          <div className="incident-actions"><button onClick={() => openDialog('evidence')}><Icon name="plus"/>Add evidence</button><button className="primary" onClick={exportMarkdown}>Export handoff <Icon name="external" size={17}/></button></div></div>
        <div className="incident-navigation"><div className="tabs" role="tablist" aria-label="Investigation sections" onKeyDown={switchTab}>
          {tabs.map((name, index) => <button key={name} type="button" id={'section-tab-' + index} role="tab" aria-controls="investigation-content" aria-selected={tab === name}
            tabIndex={tab === name || !['Overview', 'Evidence', 'Recovery'].includes(tab) && name === 'Overview' ? 0 : -1}
            className={'tab-button ' + (['Code changes','Replay'].includes(name) ? 'desktop-tab ' : '') + (tab === name ? 'active' : '')} onClick={() => selectTab(name)}>{name}</button>)}
        </div><details className="mobile-more"><summary className={['Code changes','Replay'].includes(tab) ? 'peach' : ''}>{['Code changes','Replay'].includes(tab) ? tab : 'More'} <Icon name="down" size={13}/></summary>
          <div>{['Code changes','Replay'].map((name) => <button key={name} onClick={(event) => { const menu = event.currentTarget.closest('details'); menu.open = false; menu.querySelector('summary').focus(); selectTab(name); }}>{name}</button>)}</div></details></div>
        <div className="detailbody" id="investigation-content" role="tabpanel" aria-labelledby={'section-tab-' + tabs.indexOf(tab)}>
          {tab === 'Overview' && <InvestigationDashboard key={id} item={item} analysis={analysis} intelligence={intelligence?.id === id ? intelligence.value : null}
            loadError={intelFailed} selectTab={selectTab} openEvidence={openEvidence} openEdit={() => openDialog('edit')}/>}
          {tab === 'Evidence' && <Evidence item={item} setDialog={openDialog}/>}
          {tab === 'Code changes' && <CodeChanges item={item} prompt={result.prompt} setDialog={openDialog} setNotice={setNotice} setError={setError}/>}
          {tab === 'Recovery' && <Recovery item={item} analysis={analysis} setDialog={openDialog}/>}
          {tab === 'Replay' && <Replay key={id} investigationId={id}/>}
        </div>
      </section> : loading ? <p className="empty" role="status">Loading investigation…</p> : <a href={listPath}>Return to investigations</a> :
        section === 'overview' ? loading ? <p className="empty" role="status">Loading workspace…</p> : !error && <Overview items={items} openInvestigation={(selectedId) => { location.hash = investigationPath(selectedId); }} onCreate={() => openDialog('create')}/> :
        <InvestigationList items={items} loading={loading} error={error} onCreate={() => openDialog('create')}/>}
    </main>
    {dialog && <Dialog name={dialog} item={item} close={closeDialog} submit={submit} error={formError} saving={saving}/>}
  </>;
}
