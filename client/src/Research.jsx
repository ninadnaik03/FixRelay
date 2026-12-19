import React, { useEffect, useRef, useState } from 'react';
import data from 'virtual:fixrelay-research';
import { useVisibility } from './Motion.js';
import { repository } from './Navigation.jsx';

const integer = (n) => n.toLocaleString('en-US');
const pct = (n) => (n * 100).toFixed(2) + '%';
const asScore = (label) => /MRR|F1|Brier|ECE/.test(label);
const format = (row, value) => row.unit ? value.toFixed(2) + ' ' + row.unit : asScore(row.label) ? value.toFixed(4) : pct(value);
export const explanations = {
  'Top-1': 'How often the actual listed cause was ranked first.',
  'Top-3': 'How often any true listed cause was ranked in the first three.',
  MRR: 'Averages the inverse rank of the first true listed cause. First place contributes one.',
  'Selective accuracy': 'Among diagnoses FixRelay issued, how often it chose a supportable true cause.',
  Coverage: 'The share of all incidents where FixRelay issued a diagnosis.',
  'Omitted-cause rejection': 'How often FixRelay withheld an answer when the true cause was absent from the candidate list.',
  'Known-cause rejection': 'How often FixRelay withheld a diagnosis when the listed cause was observable.',
  'Known-cause rejection including censored cases': 'Includes listed-cause cases where the needed evidence was deliberately withheld.',
  'Attribution precision': 'The share of cited supporting observations that matched the labelled evidence.',
  'Attribution recall': 'The share of labelled supporting observations FixRelay cited. Withheld diagnoses count as missed citations.',
  'False recovery verification': 'How often FixRelay incorrectly verified recovery among cases with a non-pass outcome.',
  'Recovery macro-F1': 'Balances classification quality evenly across pass, fail, partial and inconclusive outcomes.',
  'Recovery F1 at 25% missing': 'Four-class recovery score after dropping 25% of observations at random.',
  'Recovery F1 at 50% missing': 'Four-class recovery score after dropping 50% of observations at random.',
  'Recovery F1 at ±420 s': 'Four-class recovery score after perturbing timestamps by up to 420 seconds.',
  'ECE (selected logistic)': 'Expected calibration error compares predicted correctness with actual correctness across probability bins.',
  'Brier score': 'Mean squared error of the offline correctness estimates. Lower is better.',
  'Duplicate invariance': 'The leading candidate, acceptance decision and recovery state stayed the same after observation duplication.',
  'Order invariance': 'The leading candidate, acceptance decision and recovery state stayed the same after observation reordering.',
  'Handoff citation validity': 'The v4 target artifacts do not report this metric.',
  'Ranking p95': '95th percentile elapsed time in a warm, isolated ranking process.',
  'Graph construction p95': '95th percentile elapsed time to construct the evidence graph in a warm process.',
  'HTTP intelligence p95': '95th percentile HTTP response time including a MongoDB read.',
  'Graph heap growth p95': '95th percentile positive heap delta measured before and after graph construction.',
  'Top-1 difference versus PR #5': 'Paired difference on identical v4 challenge cases. The interval uses family-level bootstrap sampling.',
  'Top-1 difference versus learned baseline': 'Paired difference against the strongest ranker in the comparison.',
};

function Count({ value, animate }) {
  const ref = useRef(null);
  const visible = useVisibility(ref);
  const started = useRef(false);
  const [screen, setScreen] = useState(value);
  useEffect(() => {
    if (!visible || !animate) { setScreen(value); return; }
    if (started.current) return;
    started.current = true;
    let frame, start;
    const draw = (time) => {
      start ??= time;
      const fraction = Math.min(1, (time - start) / 700);
      setScreen(Math.round(value * (1 - (1 - fraction) ** 3)));
      if (fraction < 1) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [animate, value, visible]);
  return <strong ref={ref}><span className="sr-only">{integer(value)}</span><span aria-hidden="true">{integer(animate && visible ? screen : value)}</span></strong>;
}

export function ResearchChart({ title, summary, rows, series, axis, animate, details }) {
  const ref = useRef(null);
  const shown = useVisibility(ref);
  const [selected, setSelected] = useState(null);
  const max = axis === 'ms' ? Math.ceil(Math.max(...rows.flatMap((r) => series.map((s) => r[s.key]))) / 100) * 100 : 1;
  const x = (index) => 58 + (index + .5) * (400 / rows.length);
  const y = (value) => 144 - value / max * 108;
  const chosen = selected ?? rows.length - 1;
  return <figure ref={ref} className={details ? 'research-chart graph-latency' : 'research-chart'} data-entered={shown && animate}><figcaption><strong>{title}</strong><small>{summary}</small></figcaption>
    <svg viewBox="0 0 470 182" role="group" aria-label={title + ' chart'}>
      {[0, .25, .5, .75, 1].map((value) => <g key={value}><line x1="55" y1={y(value * max)} x2="458" y2={y(value * max)} className="plot-grid"/>
        <text x="48" y={y(value * max) + 4} textAnchor="end">{axis === '%' ? Math.round(value * 100) + '%' : value * max}</text></g>)}
      {series.map((s, si) => <g className={'chart-series series-' + si} key={s.key}>
        {(rows.length > 4 || axis === 'ms') && <polyline className="research-trend" points={rows.map((r, index) => x(index) + ',' + y(r[s.key])).join(' ')}/>}
        {rows.map((r, index) => {
          const label = s.label + ', ' + r.label + ', ' + (axis === '%' ? pct(r[s.key]) : r[s.key].toFixed(axis === 'ms' ? 1 : 3) + (axis === 'ms' ? ' ms' : ''));
          const dx = rows.length <= 4 && axis !== 'ms' ? (si - (series.length - 1) / 2) * 23 : 0;
          return <g key={r.label} tabIndex={0} role="button" aria-label={label} aria-pressed={details ? index === chosen : undefined} onFocus={() => setSelected(index)} onPointerEnter={() => setSelected(index)} onClick={() => setSelected(index)}
            onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelected(index); } }}>
            {rows.length <= 4 && axis !== 'ms' ? <rect x={x(index) - 10 + dx} y={y(r[s.key])} width="20" height={Math.max(0, 144 - y(r[s.key]))} rx="2"/> : <circle cx={x(index)} cy={y(r[s.key])} r="5"/>}
          </g>;
        })}</g>)}
      {rows.map((r, index) => <text key={r.label} x={x(index)} y="164" textAnchor="middle">{r.label}</text>)}
    </svg>
    {details ? details(rows[chosen]) : <div className="chart-readout"><strong>{rows[chosen].label}</strong>{series.map(({ label, key }, index) => <span key={key} className={'readout-' + index}>{label} {axis === '%' ? pct(rows[chosen][key]) : rows[chosen][key].toFixed(axis === 'ms' ? 2 : 3) + (axis === 'ms' ? ' ms' : '')}</span>)}</div>}
  </figure>;
}

function GraphLatency({ animate, series }) {
  const [prior, current] = data.latency;
  const priorBySize = new Map(prior.rows.filter((row) => row.stage === 'graph').map((row) => [row.n, row.p95]));
  const rows = current.rows.filter((row) => row.stage === 'graph').map(({ n, p95 }) => ({ n, label: n >= 1000 ? n / 1000 + 'k' : String(n), current: p95, prior: priorBySize.get(n) }));
  const largest = rows.at(-1);
  const slowerAt = rows.filter((row) => row.current > row.prior).map((row) => row.n);
  return <ResearchChart title="Graph latency by workload" summary="Warm-process p95 in milliseconds · observation counts"
    rows={rows} axis="ms" animate={animate} series={series} details={(row) => {
      const reduction = row.prior ? (row.prior - row.current) / row.prior : null;
      return <div className="latency-insights" role="group" aria-label="Selected workload performance">
        <strong>{integer(row.n)} observations</strong>
        <dl><div><dt>FixRelay v4 p95</dt><dd>{row.current.toFixed(2)} ms</dd></div><div><dt>PR #5 p95</dt><dd>{row.prior.toFixed(2)} ms</dd></div></dl>
        {reduction === 0 ? <p>Same measured latency as PR #5</p> : reduction != null && <p>{(Math.abs(reduction) * 100).toFixed(1)}% {reduction > 0 ? 'lower' : 'higher'} than PR #5</p>}
        <small>Latency rises with observation count. V4 is slower through {integer(slowerAt.at(-1))} observations and faster at {integer(largest.n)} in this benchmark.</small>
      </div>;
    }}/>;
}

function population(row) {
  if (row.workload) return integer(row.workload) + ' observations per workload';
  if (row.interval) return 'Paired challenge · ' + (row.interval.low * 100).toFixed(2) + ' to ' + (row.interval.high * 100).toFixed(2) + ' pp, 95% CI';
  if (row.unmeasured) return 'V4 evaluation';
  if (/F1 at/.test(row.label)) return integer(data.panel) + '-incident challenge panel · 4 outcomes';
  if (/invariance/.test(row.label)) return integer(row.num) + ' / ' + integer(row.den) + ' panel incidents';
  if (row.label === 'Recovery macro-F1') return integer(data.challenge) + ' incidents · 4 outcomes';
  if (row.label === 'MRR') return integer(row.den) + ' listed-cause incidents';
  return row.num == null ? integer(row.den) + ' challenge incidents' : integer(row.num) + ' / ' + integer(row.den);
}

export default function Research({ animate }) {
  const [comparison, setComparison] = useState('top1');
  const bars = data.methods.slice().sort((a, b) => b[comparison].value - a[comparison].value);
  const v4 = data.methods.find((r) => r.key === 'revised');
  const prior = data.methods.find((r) => r.key === 'pr5');
  const pairs = [{ key: 'current', label: 'FixRelay v4' }, { key: 'prior', label: 'PR #5' }];
  return <section className="research-section" aria-labelledby="research-title">
    <div className="section-intro"><h2 id="research-title">{integer(data.totals.incidents)} synthetic incidents.<br/>{integer(data.totals.families)} scenario family configurations.</h2>
      <p>Real incidents are difficult to collect and label consistently. The benchmark simulates deployment regressions, dependency failures, missing causes, and recovery so the same conditions can be tested repeatedly.</p></div>
    <div className="research-counts">
      {[[data.totals.incidents, 'Synthetic incidents'], [data.totals.families, 'Family configurations'], [data.final, 'Final evaluation'], [data.challenge, 'Shifted challenge'], [data.methods.length - 1, 'Comparison methods']].map(([value, label]) =>
        <div key={label}><Count value={value} animate={animate}/><span>{label}</span></div>)}
    </div>
    <details className="research-details"><summary>How the evaluation works</summary>
      <p>Development and validation choose methods. Calibration families fit offline confidence mappings. The final and distribution-shift challenge families stay separate. The challenge uses unfamiliar simulation mechanisms to test transfer.</p>
      <ul>{data.splits.map((s) => <li key={s.name}>{s.name} · {integer(s.incidents)} incidents from {integer(s.families)} family configurations</li>)}</ul>
      <p>In omitted-cause tests the true cause is deliberately left out of the candidate list. Recovery is evaluated across pass, fail, partial and inconclusive states, including missing observations and jittered event times.</p>
      <a href="#/docs/benchmark-methodology">Methodology and reproduction</a>
    </details>
    <div className="research-visuals">
      <section className="research-chart ranking-compare"><div className="feature-head"><div><h3>Ranking comparison</h3><small>Shared v4 challenge inputs · listed causes</small></div>
        <label><span className="sr-only">Ranking comparison metric</span><select value={comparison} onChange={(e) => setComparison(e.target.value)}><option value="top1">Top-1</option><option value="top3">Top-3</option></select></label></div>
        <div>{bars.map((row) => <div className={'comparison-row ' + (row.key === 'revised' ? 'comparison-current' : '')} key={row.key}><span>{row.label}</span>
          <span className="comparison-track"><span style={{ width: row[comparison].value * 100 + '%' }}/></span><strong title={integer(row[comparison].num) + ' of ' + integer(row[comparison].den)}>{pct(row[comparison].value)}</strong></div>)}</div></section>
      <ResearchChart title="Selective accuracy and coverage" summary="Calibrated confidence ordering · full challenge" rows={data.risk.map((r) => ({ ...r, label: Math.round(r.requested * 100) + '%' }))} axis="%" animate={animate}
        series={[{ key: 'accuracy', label: 'Accuracy' }, { key: 'coverage', label: 'Coverage' }]}/>
      <ResearchChart title="Omitted-cause rejection" summary={integer(v4.omitted.den) + ' challenge cases with the true cause absent'}
        rows={[{ label: 'Rejection', current: v4.omitted.value, prior: prior.omitted.value }]} axis="%" animate={animate} series={pairs}/>
      <ResearchChart title="Distribution shift" summary="Final and challenge families · different populations"
        rows={data.heldOut.map((r) => ({ ...r, top1: r.top1.value, selective: r.selective.value }))} axis="%" animate={animate}
        series={[{ key: 'top1', label: 'Top-1' }, { key: 'selective', label: 'Accuracy when answering' }]}/>
      <ResearchChart title="Recovery under missing observations" summary={integer(data.panel) + ' challenge cases · recovery macro-F1'}
        rows={data.recovery.map((r) => ({ ...r, label: r.percent + '%' }))} animate={animate} series={pairs}/>
      <ResearchChart title="Recovery under timestamp jitter" summary={integer(data.jitterPanel) + ' exploratory challenge cases · recovery macro-F1'}
        rows={data.jitter.map((r) => ({ ...r, label: '±' + r.seconds + ' s' }))} animate={animate} series={pairs}/>
      <GraphLatency animate={animate} series={pairs}/>
    </div>
    <h3 className="matrix-title">Evaluation matrix</h3>
    <div className="matrix-frame"><table><caption className="sr-only">FixRelay v4 evaluated metrics and research targets</caption>
      <thead><tr>{['Metric', 'Target', 'Measured result', 'Evaluation population', 'Outcome'].map((s) => <th key={s} scope="col">{s}</th>)}</tr></thead>
      <tbody>{[...data.matrix, ...data.extra].map((row) => <tr key={row.label}><th scope="row"><details><summary>{row.label}</summary><p>{explanations[row.label]}</p></details></th>
        <td data-label="Target">{row.threshold == null ? '—' : row.comparison + format(row, row.threshold)}</td>
        <td data-label="Measured result">{row.unmeasured ? 'Unmeasured' : format(row, row.value)}</td><td data-label="Evaluation population">{population(row)}</td>
        <td data-label="Outcome" className={row.met ? undefined : row.met === false ? 'peach' : 'muted'}>{row.unmeasured ? 'Unmeasured' : row.threshold == null ? 'No target' : row.met ? 'Met' : 'Missed'}</td>
      </tr>)}</tbody></table></div>
    <details className="research-details"><summary>Limitations and external telemetry</summary><p>Synthetic scale does not establish production accuracy. Family configurations can share generator structure. Unfamiliar failure mechanisms and missing evidence can reduce accuracy and coverage. FixRelay may abstain when evidence is insufficient. These research measurements are separate from operational incidents.</p>
      <p>In the externally labelled RCAEval check, FixRelay accepted {data.external.accepted} of {data.external.eligible} eligible metric-only fault injections. This limited check did not establish performance on real incidents.</p>
      <a href={repository + '/blob/0af7076/docs/incident-intelligence-v4/report.md'}>Read the full evaluation report ↗</a></details>
  </section>;
}
