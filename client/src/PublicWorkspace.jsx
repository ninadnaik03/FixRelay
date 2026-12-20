import React, { useState } from 'react';
import scores from 'virtual:fixrelay-demo-scores';
import { demoFixtures } from './demo-fixtures.js';
import { Icon } from './Icons.jsx';
import TelemetryChart, { metricValue } from './TelemetryChart.jsx';

const tabs = ['Evidence', 'Diagnosis', 'Recovery', 'Replay'];

export default function PublicWorkspace() {
  const [caseIndex, setCaseIndex] = useState(0);
  const [tab, setTab] = useState('Evidence');
  const [traceAdded, setTraceAdded] = useState(false);
  const [step, setStep] = useState(0);
  const fixture = demoFixtures[caseIndex];
  const diagnosis = scores[caseIndex][traceAdded ? 2 : 1];
  const points = fixture.points.map((value, index) => ({ value, time: Date.UTC(2026, 0, 20, 11, 25) + index * 35000 / (fixture.points.length - 1) * 60 }));
  const selectedEvidence = fixture.evidence[step];

  function selectCase(index) {
    setCaseIndex(index);
    setTraceAdded(false);
    setStep(0);
    setTab('Evidence');
  }

  return <main className="workspace-main public-workspace" id="main">
    <div className="titlebar"><div><h1>Explore an investigation</h1><p>Inspect the observations, competing causes and recovery checks behind a synthetic incident.</p></div><span className="synthetic-tag">Browser demo · synthetic data</span></div>
    <p className="public-workspace-note">This public walkthrough runs in your browser. It uses the same deterministic fixture and diagnosis logic as the product demonstration. To create and save investigations, <a href="#/docs/quick-start/prerequisites">run the full workspace locally</a> with its API and MongoDB.</p>
    <div className="public-cases" role="group" aria-label="Choose an incident">
      {demoFixtures.map((entry, index) => <button key={entry.title} type="button" className={index === caseIndex ? 'selected' : ''} aria-pressed={index === caseIndex} onClick={() => selectCase(index)}>{entry.title}</button>)}
    </div>
    <section className="workspace-panel" aria-label={fixture.title}>
      <div className="public-case-heading"><div><h2>{fixture.title}</h2><p>{fixture.item.service} · {fixture.item.environment} · {fixture.description}</p></div><code>{fixture.metric} · {metricValue(Math.max(...fixture.points), fixture.unit)} peak</code></div>
      <div className="tabs" role="tablist" aria-label="Investigation sections">{tabs.map((name) => <button key={name} type="button" role="tab" aria-selected={tab === name} className={tab === name ? 'active' : ''} onClick={() => setTab(name)}>{name}</button>)}</div>
      <div className="public-tab" role="tabpanel">
        {tab === 'Evidence' && <><p>These synthetic observations are available to the current diagnosis. Open Diagnosis to add the independent trace and dependency check.</p>{fixture.evidence.slice(0, traceAdded ? 5 : 3).map((entry) => <article className="entry" key={entry.id}><strong>{entry.id} · {entry.type.toUpperCase()} · {entry.payload.message}</strong><small>{entry.source} · {entry.service} / {entry.environment}</small><small>Provenance: {entry.provenance}</small></article>)}</>}
        {tab === 'Diagnosis' && <><div className="public-case-heading"><div><h3>Competing causes</h3><p>{diagnosis.reason}</p></div><button type="button" onClick={() => setTraceAdded((value) => !value)} aria-pressed={traceAdded}>{traceAdded ? 'Remove independent trace' : 'Add independent trace · T1'}</button></div><p>Status: <strong>{diagnosis.status}</strong>. Scores come from the shared deterministic diagnosis policy.</p>{diagnosis.ranked.map((entry) => <article className="entry" key={entry.id}><strong>{entry.text} · {entry.score.toFixed(2)} points</strong><small>{entry.contributions.map((part) => `${part.kind}: ${part.evidenceIds.join(', ')}`).join(' · ') || 'No supporting evidence yet'}</small></article>)}</>}
        {tab === 'Recovery' && <><h3>Recovery check</h3><p>{fixture.action} at the marked point. The illustrated target is {metricValue(fixture.threshold, fixture.unit)}; compare the samples after the intervention with that threshold.</p><TelemetryChart title={`${fixture.title} synthetic ${fixture.metric}`} unit={fixture.unit} points={points} simulated marker={{ time: points[fixture.rollbackIndex].time, label: fixture.action, recovered: true }}/><p className="public-workspace-note">This chart is illustrative. A production recovery decision requires real, comparable observations and the API assessment.</p></>}
        {tab === 'Replay' && <><h3>Full incident replay</h3><p>The complete synthetic timeline includes observations beyond the current diagnosis stage.</p><div className="public-replay-controls"><button type="button" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0}>Previous</button><span>Step {step + 1} of {fixture.evidence.length}</span><button type="button" onClick={() => setStep(Math.min(fixture.evidence.length - 1, step + 1))} disabled={step === fixture.evidence.length - 1}>Next <Icon name="arrow" size={15}/></button></div><article className="entry"><strong>{selectedEvidence.id} · {selectedEvidence.payload.message}</strong><small>{selectedEvidence.source} · {new Date(selectedEvidence.observedAt).toLocaleString()}</small><p>{selectedEvidence.type} observation for {selectedEvidence.service} in {selectedEvidence.environment}.</p></article></>}
      </div>
    </section>
  </main>;
}
