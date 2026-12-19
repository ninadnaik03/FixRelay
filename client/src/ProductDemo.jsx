import React, { useLayoutEffect, useRef } from 'react';
import scores from 'virtual:fixrelay-demo-scores';
import { demoFixtures } from './demo-fixtures.js';
import { Icon } from './Icons.jsx';
import { useTimeline, useVisibility } from './Motion.js';
import TelemetryChart, { metricValue } from './TelemetryChart.jsx';

const playbackRate = 1.16;

export const scenes = [
  ['detected', 4800, 'Evidence'], ['opened', 4200, 'Evidence'], ['collection', 4800, 'Evidence'],
  ['dependencies', 4600, 'Evidence'], ['diagnosis', 5100, 'Diagnosis'], ['abstention', 5400, 'Diagnosis'],
  ['handoff', 4600, 'Diagnosis'], ['recovery', 6200, 'Recovery'], ['replay', 5000, 'Recovery'],
];
export const loopDuration = scenes.reduce((sum, [, duration]) => sum + duration, 0);
export function sceneAt(elapsed) {
  const loop = Math.floor(elapsed / loopDuration);
  let progress = elapsed % loopDuration;
  for (const [name, duration, tab] of scenes) {
    if (progress < duration) return { name, duration, tab, progress, loop };
    progress -= duration;
  }
  throw new Error('Invalid demo position');
}
const start = Date.UTC(2026, 0, 20, 11, 25);
const chart = (fixture) => fixture.points.map((value, index) => ({ value, time: start + index * 35000 / 47 * 60 }));
const label = (t) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(t));

function DemoPointer({ frame, step, enabled }) {
  const cursor = useRef(null), last = useRef(null);
  useLayoutEffect(() => {
    const body = frame.current, dot = cursor.current;
    if (!enabled) { last.current = null; return; }
    const target = body.querySelector('[data-demo-target="true"]');
    if (!target) return;
    const move = () => {
      const bounds = body.getBoundingClientRect(), element = target.getBoundingClientRect();
      const current = [Math.round(element.left - bounds.left + element.width * .72), Math.round(element.top - bounds.top + element.height * .62)];
      const old = last.current ?? [Math.max(4, current[0] - 32), current[1] + 12];
      const dx = current[0] - old[0], dy = current[1] - old[1];
      const keyframes = [[...old], [old[0] + .3 * dx, old[1] + .2 * dy + 16], [old[0] + .83 * dx, old[1] + .79 * dy + 4], current]
        .map(([x, y]) => ({ transform: 'translate(' + x + 'px,' + y + 'px)' }));
      dot.getAnimations().forEach((animation) => animation.cancel());
      dot.style.transform = keyframes.at(-1).transform;
      dot.animate(keyframes, { duration: 1030 / playbackRate, easing: 'cubic-bezier(.25,.5,.21,1)' });
      dot.querySelector('.touch-mark').animate([{ opacity: 0, scale: '.5' }, { opacity: 0, scale: '.9', offset: .75 }, { opacity: .64, scale: '1', offset: .84 }, { opacity: 0, scale: '1.5' }], 1450 / playbackRate);
      last.current = current;
    };
    move();
    const resize = new ResizeObserver((events) => {
      if (events[0].target.clientWidth !== size) { size = events[0].target.clientWidth; move(); }
    });
    let size = body.clientWidth;
    resize.observe(body);
    return () => {
      resize.disconnect();
      dot.getAnimations().forEach((animation) => animation.cancel());
      dot.querySelector('.touch-mark').getAnimations().forEach((animation) => animation.cancel());
    };
  }, [frame, step, enabled]);
  return <div ref={cursor} className="demo-pointer" hidden={!enabled}><svg viewBox="0 0 24 28" aria-hidden="true"><path d="M2 2v21l6-5 4 8 4-2-4-8 8-1z" fill="#f5f2ec" stroke="#121212" strokeWidth="1.6"/></svg><span className="touch-mark"/></div>;
}

function Dependencies({ fixture, detailed = false, running, selected }) {
  return <div className={'demo-dependencies' + (detailed ? ' expanded' : '')} data-playing={running}>
    {detailed && <h3>Dependency propagation</h3>}
    <div className="service-flow">{fixture.services.map((service, index) => <React.Fragment key={service}>
      {index > 0 && <span className="flow-edge"><Icon name="arrow"/>{detailed && <i/>}</span>}
      <span className={'service-node' + (index === (selected ? 1 : 0) ? ' implicated' : '')} data-demo-target={index === 0 ? 'true' : undefined}>
        <Icon name={index === 0 ? 'cart' : index === fixture.services.length - 1 ? 'card' : 'cube'}/>{service}
      </span>
    </React.Fragment>)}</div>
    {detailed && <p className="muted">An error at {fixture.services[0]} followed the directed request path. Compare local observations before attributing downstream symptoms.</p>}
  </div>;
}

function DemoEvidence({ fixture, count, selected }) {
  return <div className="demo-inner-panel"><div className="feature-head"><h3>Evidence records</h3><span>{count} observations</span></div>
    <div className="demo-evidence-list">{fixture.evidence.slice(0, count).map((row, index) => <div key={row.id} className={selected && index === 1 ? 'picked' : ''} data-demo-target={index === 1 ? 'true' : undefined}>
      <Icon name={{ deploy: 'code', log: 'log', trace: 'arrow', metric: 'activity' }[row.type]}/><span><strong>{row.payload.message}</strong><small>{row.service} · {row.source}</small></span><code>{row.id}</code>
    </div>)}</div></div>;
}

function DemoDiagnosis({ result, prompt, accepted, name }) {
  return <div className="demo-inner-panel"><h3>{name}</h3><p className={result.status === 'supported' ? 'peach' : 'muted'}>{result.reason}</p>
    {result.ranked.map((entry) => <div className="demo-hypothesis" key={entry.id}><div><strong>{entry.text}</strong><span>{entry.score.toFixed(2)} points</span></div>
      <div className="score-track"><span style={{ width: Math.min(100, Math.max(0, entry.score * 23)) + '%' }}/></div>
      {!!entry.contributions.length && <small>{entry.contributions.map((p) => (p.points > 0 ? '+' : '−') + ' ' + (p.kind === 'contradict' ? 'Contradiction' : 'Support') + ' ' + p.evidenceIds.join(', ')).join(' · ')}</small>}
    </div>)}
    {prompt && <div className={'demo-record' + (accepted ? ' picked' : '')} data-demo-target="true"><Icon name="plus"/>{accepted ? 'Independent trace added · T1' : 'Collect an independent service trace'}</div>}</div>;
}

export default function ProductDemo({ paused, generation }) {
  const frame = useRef(null);
  const visible = useVisibility(frame);
  const running = visible && !paused;
  const elapsed = useTimeline(running, generation);
  const active = sceneAt(elapsed * playbackRate);
  const fixtureIndex = active.loop % demoFixtures.length;
  const fixture = demoFixtures[fixtureIndex];
  const [incomplete, observed, full] = scores[fixtureIndex];
  const { name, progress, duration, tab } = active;
  const acted = progress >= 1200;
  const points = chart(fixture);
  const afterFix = Math.min(fixture.points.length, Math.floor(fixture.rollbackIndex + (fixture.points.length - fixture.rollbackIndex) * Math.max(0, progress - 1200) / (duration - 1450)));
  const received = points.slice(fixture.rollbackIndex + 1, afterFix);
  const verified = received.length >= 4 && received.at(-1).time - received[0].time >= 6 * 60000 &&
    received.slice(-4).every((point) => point.value <= fixture.threshold);
  const detected = Math.min(fixture.rollbackIndex, 16 + Math.floor(progress / 260));
  const replayLate = progress > 3500;
  const marker = { time: points[fixture.rollbackIndex].time, label: fixture.action, recovered: verified || paused };
  const current = ['recovery', 'replay'].includes(name) ? points[(name === 'recovery' ? afterFix : replayLate ? points.length : fixture.rollbackIndex) - 1] : null;
  const incidentView = name === 'detected' || name === 'opened';
  return <figure id="demo" className="demo-frame" ref={frame} aria-label="Synthetic FixRelay demonstration" data-demo-scene={name} data-demo-loop={active.loop} data-running={running} style={{ '--demo-playback-rate': playbackRate }}>
    <figcaption className="demo-caption"><strong>{fixture.title}</strong><span>Synthetic demo</span></figcaption>
    <p className="sr-only">The demo alternates between a checkout deployment regression and a search dependency failure. Each synthetic investigation detects degradation, gathers evidence, traces dependencies, ranks causes, requests an independent trace when evidence is insufficient, prepares a Code0 handoff, checks recovery and replays earlier decisions.</p>
    <div className="demo-visual" aria-hidden="true">
      <div className="demo-tabs">{['Evidence', 'Diagnosis', 'Recovery'].map((entry) => <span key={entry} className={entry === tab ? 'current' : ''} data-demo-target={entry === tab && !['detected', 'dependencies', 'abstention', 'handoff', 'replay'].includes(name) ? 'true' : undefined}>{entry}</span>)}</div>
      <div className="demo-stage" key={name}>
        {incidentView && <div className="demo-split incident-opening">
          <Dependencies fixture={fixture} selected={name === 'opened' && acted} running={running}/>
          <div className="demo-chart"><h3>{fixture.metric}</h3><TelemetryChart title={fixture.metric} unit={fixture.unit} points={points} simulated
            limit={paused ? points.length : name === 'detected' ? detected : fixture.rollbackIndex}
            selected={acted ? Math.min(detected - 1, fixture.rollbackIndex - 5) : undefined}
            marker={paused ? marker : acted ? { time: points[4].time, label: 'Deploy' } : undefined}/></div>
          {name === 'detected' && !paused && <div className="scene-summary"><span>{metricValue(points[detected - 1].value, fixture.unit)} · {fixture.metric}</span><span>{(1360 - detected * 8).toLocaleString('en-US')} successful requests/min</span></div>}
          {name === 'opened' && <div className="scene-summary"><span>{acted ? 2 + Math.min(3, Math.floor(progress / 850)) : 2} evidence records</span><span>{fixture.services[0]} · staging</span></div>}
        </div>}
        {name === 'collection' && <DemoEvidence fixture={fixture} count={Math.min(5, 2 + Math.floor(progress / 1000))} selected={acted}/>}
        {name === 'dependencies' && <Dependencies fixture={fixture} detailed selected={acted} running={running}/>}
        {name === 'diagnosis' && <DemoDiagnosis result={acted ? full : observed} name="Competing hypotheses"/>}
        {name === 'abstention' && <DemoDiagnosis result={acted ? full : incomplete} name={acted ? 'Diagnosis updated with trace' : 'Earlier snapshot · Insufficient evidence'} prompt accepted={acted}/>}
        {name === 'handoff' && <div className="demo-split handoff-demo"><section className="demo-inner-panel"><h3>Changed file</h3><p className="muted">Synthetic commit fixture · verified file</p><code>{fixture.file}</code>
          <pre><span className="muted">− useReleaseDefaults()</span>{'\n'}<span className="peach">+ restoreKnownGoodPolicy()</span></pre><div data-demo-target="true" className="demo-record"><Icon name="code"/>Generate Code0 handoff</div></section>
          <section className="demo-inner-panel"><h3>Code0 handoff</h3><dl><dt>Facts</dt><dd>[D1] Release recorded · [T1] Trace captured</dd><dt>Suspected cause</dt><dd>{full.ranked[0].text}</dd><dt>Repair</dt><dd>{acted ? 'Restore known-good policy.' : 'Review cited evidence.'}</dd><dt>Verify / rollback</dt><dd>Check {fixture.metric} against {metricValue(fixture.threshold, fixture.unit)}; revert on relapse.</dd></dl></section></div>}
        {name === 'recovery' && <div className="demo-split recovery-demo"><div className="demo-chart"><h3>{fixture.metric}</h3><TelemetryChart title={fixture.metric} unit={fixture.unit} points={points} simulated limit={afterFix} marker={acted ? marker : undefined} selected={afterFix - 1}/></div>
          <div className="demo-inner-panel"><h3>Recovery assessment</h3><dl><dt>Peak</dt><dd>{metricValue(Math.max(...fixture.points), fixture.unit)}</dd><dt>Current</dt><dd>{metricValue(current?.value, fixture.unit)}</dd><dt>Evidence</dt><dd>{acted ? 6 : 5} records</dd><dt>Outcome</dt><dd className={verified ? 'pass' : ''}>{verified ? 'Passed' : 'Awaiting sustained evidence'}</dd></dl></div></div>}
        {name === 'replay' && <div className="demo-inner-panel"><h3>Incident replay</h3><div className="demo-evidence-list">{fixture.evidence.filter((_, index) => [0, 1, 3, 5].includes(index)).map((row, index) =>
          <div key={row.id} className={index === (replayLate ? 3 : acted ? 2 : 0) ? 'picked' : ''} data-demo-target={index === (replayLate ? 3 : acted ? 2 : 0) ? 'true' : undefined}><time>{label(row.observedAt)}</time><strong>{row.payload.message}</strong></div>)}</div><p>{replayLate ? 'Recovery passed · assessment available' : acted ? full.ranked[0].text + ' · supported by trace' : 'Diagnosis withheld · trace unavailable at this time'}</p></div>}
      </div>
      <DemoPointer frame={frame} step={active.loop + name + (name === 'replay' ? String(acted) + String(replayLate) : '')} enabled={running}/>
    </div>
  </figure>;
}
