import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import scores from 'virtual:fixrelay-demo-scores';
import { demoFixtures } from './demo-fixtures.js';
import { Icon } from './Icons.jsx';
import { repository } from './Navigation.jsx';
import { useTimeline, useVisibility } from './Motion.js';
import ProductDemo from './ProductDemo.jsx';
import VideoWalkthrough from './VideoWalkthrough.jsx';
import TelemetryChart, { metricValue } from './TelemetryChart.jsx';

const Research = lazy(() => import('./Research.jsx'));
function HeroArt({ playing }) {
  return <div className="hero-art" aria-hidden="true" data-playing={playing}>
    <svg className="art-branch" viewBox="0 0 132 110"><path d="M28 82c8-20 35-18 35-53M28 82c21-30 54 6 78-40"/><path className="branch-trace animated" pathLength="1" d="M28 82c8-20 35-18 35-53M28 82c21-30 54 6 78-40"/><circle cx="28" cy="90" r="9"/><circle cx="63" cy="20" r="9"/><circle cx="108" cy="34" r="9"/><path className="art-dots" d="M61 102v8h61"/></svg>
    <svg className="art-terminal" viewBox="0 0 150 108"><rect x="4" y="5" width="114" height="76" rx="6"/><path d="M4 21h114M22 34l10 8-10 8m17 0h11"/><circle cx="13" cy="13" r="1.2"/><circle cx="20" cy="13" r="1.2"/><circle cx="27" cy="13" r="1.2"/><path className="terminal-command animated" pathLength="1" d="M39 43h49m-49 10h31"/><path className="art-dots" d="M136 53v47H44"/></svg>
    <svg className="art-wave" viewBox="0 0 145 100"><path className="art-dots" d="M4 1v90h122"/><path d="M14 62h14c6 0 6-13 12-13s7 19 13 19 7-35 14-35 8 46 15 46 7-33 15-33 7 16 14 16h26"/><path className="wave-trace animated" pathLength="1" d="M14 62h14c6 0 6-13 12-13s7 19 13 19 7-35 14-35 8 46 15 46 7-33 15-33 7 16 14 16h26"/></svg>
    <svg className="art-database" viewBox="0 0 121 116"><path className="art-dots" d="M2 62v43h112"/><ellipse cx="68" cy="19" rx="31" ry="10"/><path d="M37 19v55c0 14 62 14 62 0V19M37 37c0 14 62 14 62 0m-62 18c0 14 62 14 62 0"/><path className="database-layer animated" d="M37 55c0 14 62 14 62 0"/></svg>
  </div>;
}

const features = [
  ['Connect the evidence', 'Attach logs, metrics, traces and deployments to the same incident. Compare measurements before treating them as agreement.', 'evidence'],
  ['Investigate competing causes', 'Follow supporting and contradictory observations as evidence changes the ranking.', 'diagnoses'],
  ['Know when evidence is insufficient', 'See why FixRelay withheld a diagnosis and which observation could resolve the gap.', 'abstain'],
  ['Trace incidents to code', 'Connect deployment history and verified changed files to the observations that led you there.', 'code'],
  ['Verify recovery', 'Distinguish stable recovery from a failed intervention, partial improvement, or an inconclusive measurement window.', 'verify'],
  ['Replay the investigation', 'Review what was available at an earlier timestamp and see how evidence changes the diagnosis.', 'replay'],
  ['Prepare a Code0 handoff', 'Give engineering a structured account of observed facts, suspected causes, repair steps and verification conditions.', 'handoff'],
];
const points = [720, 740, 790, 1050, 1190, 1330, 1690, 1450, 1890, 2400, 2150, 950, 780, 735, 720].map((value, i) => ({ value, time: Date.UTC(2026, 0, 20, 11, 25 + i) }));
const checkout = demoFixtures[0];
const [release, spike, , trace, , rollback] = checkout.evidence;
const diagnosis = scores[0][2].ranked[0].text;
const replaySteps = [
  { time: release.observedAt, title: 'Deployment', icon: 'code', evidence: release.payload.message, diagnosis: 'Diagnosis withheld · no degradation observed' },
  { time: spike.observedAt, title: 'Latency spike', icon: 'activity', evidence: `p95 latency reached ${metricValue(spike.payload.value, checkout.unit)}`, diagnosis: 'Diagnosis withheld · awaiting a corroborating trace' },
  { time: rollback.observedAt, title: 'Rollback', icon: 'rollback', evidence: `${rollback.payload.message} · trace ${trace.id} available`, diagnosis: `${diagnosis} · recovery pending` },
  { time: '2026-01-20T12:00:00.000Z', title: 'Recovery', icon: 'check', evidence: `p95 latency settled at ${metricValue(checkout.points.at(-1), checkout.unit)} after rollback`, diagnosis: `${diagnosis} · recovery verified` },
];

function AnimatedScore({ value, moving }) {
  const label = useRef(null);
  useEffect(() => {
    const element = label.current;
    if (!moving) { element.textContent = value.toFixed(2); return; }
    const from = Number(element.textContent) || 0;
    const start = performance.now();
    let frame;
    const update = (now) => {
      const progress = Math.min(1, (now - start) / 440);
      element.textContent = (from + (value - from) * (1 - (1 - progress) ** 3)).toFixed(2);
      if (progress < 1) frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [value, moving]);
  return <span ref={label}>{value.toFixed(2)}</span>;
}

function Miniature({ type, run }) {
  const ref = useRef(null);
  const visible = useVisibility(ref);
  const moving = run && visible;
  const elapsed = useTimeline(moving, 0, 180);
  const offsets = { evidence: 0, diagnoses: 240, abstain: 510, code: 130, verify: 320, replay: 570, handoff: 390 };
  const phase = moving ? Math.floor((elapsed + offsets[type]) / 1180) % 4 : 3;
  const rows = [
    ['code', 'Release r42', 'D1'], ['activity', 'p95 latency above baseline', 'M1'], ['log', 'Retry budget exhausted', 'L1'], ['arrow', 'Inventory request trace', 'T1'],
  ];
  const recovery = ['Inconclusive', 'Failed', 'Partial', 'Passed'][phase];
  return <div className={'miniature mini-' + type} ref={ref} aria-hidden="true" data-running={moving} data-phase={phase}>
    {type === 'evidence' && <><div className="mini-rows">{rows.map(([icon, name, id], index) => <div key={id} className={index <= phase ? 'available' + (index === phase ? ' current' : '') : ''}><Icon name={icon}/><span>{name}</span><code>{id}</code></div>)}</div><small>{phase > 1 ? 'Compare conflicting observations · M1' : 'Correlating sources'}</small></>}
    {type === 'diagnoses' && <div className="mini-ranked">{scores[0][Math.min(2, phase)].ranked.map((entry) => <div key={entry.id}><strong>{entry.text}</strong><div className="score-track"><span style={{ width: Math.min(100, Math.max(0, entry.score * 23)) + '%' }}/></div><small><AnimatedScore value={entry.score} moving={moving}/> evidence points · {entry.contributions.map((part) => part.evidenceIds.join(', ')).join(' · ') || 'awaiting evidence'}</small></div>)}</div>}
    {type === 'abstain' && <><div className="mini-callout"><Icon name={phase < 3 ? 'alert' : 'check'}/><div><strong>{phase < 3 ? 'Suspected missing root cause' : 'Candidate now supported'}</strong><p>{phase < 3 ? 'The worker has unexplained local errors.' : 'A worker trace corroborates the local errors.'}</p></div></div><div className="demo-record"><Icon name="plus"/>{phase < 3 ? 'Collect an independent worker trace' : 'Trace added · T1'}</div></>}
    {type === 'code' && <><small>Release r42 → verification</small><div className="demo-record"><Icon name="code"/><code>server/checkout/retry-policy.js</code></div><pre><span className="muted">− retry: releasePolicy</span>{'\n'}<span className={phase > 1 ? 'peach' : 'muted'}>+ retry: lastKnownGood</span></pre></>}
    {type === 'verify' && <><div className="feature-head"><strong>p95 latency</strong><span className={phase === 3 ? 'pass' : 'muted'}>{recovery}</span></div><TelemetryChart title="Illustrative recovery telemetry" unit="ms" points={points} simulated animateReveal limit={[10, 11, 13, 15][phase]} marker={phase > 1 ? { time: points[11].time, label: 'Rollback', recovered: phase === 3 } : undefined}/></>}
    {type === 'replay' && <><ol className="mini-steps" style={{ '--phase': phase }}>{replaySteps.map(({ time, title }, index) => <li key={time} className={index === phase ? 'picked' : ''} aria-current={index === phase ? 'step' : undefined}>
      <time dateTime={time}>{time.slice(11, 16)}</time><strong>{title}</strong></li>)}</ol>
      <div className="demo-record"><Icon name={replaySteps[phase].icon}/>{replaySteps[phase].evidence}</div><small>{replaySteps[phase].diagnosis}</small></>}
    {type === 'handoff' && <dl>{[['Observed facts', 'Release [D1] and elevated latency [M1]'], ['Suspected cause', 'Deployment regression · trace [T1]'], ['Suggested repair', 'Restore the last known-good retry policy'], ['Verification', 'Confirm latency stays below the recovery threshold']].map(([title, details], index) => <div className={index === phase ? 'picked' : ''} key={title}><dt>{title}</dt><dd>{details}</dd></div>)}</dl>}
  </div>;
}

export default function HomePage({ section, paused, reduced, toggleMotion }) {
  const [generation, restart] = useState(0);
  const [loadResearch, setLoadResearch] = useState(false);
  const hero = useRef(null), research = useRef(null);
  const heroVisible = useVisibility(hero);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setLoadResearch(true); observer.disconnect(); } }, { rootMargin: '350px' });
    observer.observe(research.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!section) return;
    document.getElementById(section)?.scrollIntoView({ behavior: paused ? 'instant' : 'smooth' });
  }, [section, paused]);
  function watch(event) {
    event.preventDefault();
    restart((value) => value + 1);
    if (location.hash !== '#demo') location.hash = 'demo';
    document.getElementById('demo').scrollIntoView({ behavior: paused ? 'instant' : 'smooth' });
  }
  return <>
    <main className="home-main" id="main">
      <section className="hero" ref={hero}>
        <HeroArt playing={!paused && heroVisible}/>
        <div className="hero-copy"><h1><span>Incidents,</span>{' '}<span>understood.</span></h1><p className="hero-accent"><span>From signal to</span>{' '}<span>verified fix.</span></p>
          <p className="hero-description">Trace failures to code and verify recovery with evidence.</p>
          <div className="hero-actions"><a className="primary" href="#/workspace">Open workspace <Icon name="external"/></a><a href="#demo" className="outline" onClick={watch}><Icon name="play"/>Watch demo</a></div></div>
      </section>
      <div className="home-width">
        <ProductDemo paused={paused} generation={generation}/>
        <div className="demo-settings">{reduced ? <span>Reduced motion</span> : <button type="button" onClick={toggleMotion} aria-pressed={paused}>{paused ? 'Resume animations' : 'Pause animations'}</button>}</div>
        <p><a href="#/workspace-demo">Explore demo workspace</a></p>
        <VideoWalkthrough videoSrc={import.meta.env.VITE_WALKTHROUGH_VIDEO_URL} posterSrc={import.meta.env.VITE_WALKTHROUGH_POSTER_URL}/>
        <section id="product" className="product-section"><h2>Turn incidents into durable fixes.</h2>
          <div className="feature-grid">{features.map(([title, text, type]) => <article key={type} className={'feature feature-' + type}>
            <div><h3>{title}</h3><p>{text}</p></div><Miniature type={type} run={!paused}/></article>)}</div>
        </section>
        <div id="benchmarks" ref={research}>{(loadResearch || section === 'benchmarks') && <Suspense fallback={<p role="status">Loading measured benchmark results…</p>}><Research animate={!paused}/><p><a href="#/benchmark-v5">Explore the 500,000-case V5 benchmark</a></p></Suspense>}</div>
      </div>
    </main>
    <footer className="site-footer"><span>FixRelay</span><a href="#/docs">Documentation</a><a href={repository}>GitHub <Icon name="external" size={15}/></a></footer>
  </>;
}
