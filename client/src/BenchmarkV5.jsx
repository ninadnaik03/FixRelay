import React, { useState } from 'react';
import results from './v5-results.json';
import { diagnoseV5 } from '../../server/src/domain/diagnosis-v5.js';

const percent = value => (100 * value).toFixed(2) + '%';
const labels = { final: 'Held-out', challenge: 'Distribution shift', adversarial: 'Adversarial' };
const example = import.meta.env.BASE_URL + 'assets/v5-telemetry-example.json';
const sampleSeries = values => Array.isArray(values) && values.length <= 1200 &&
  values.every(value => value === null || Number.isFinite(value));

function checkInput(input) {
  if (!Array.isArray(input?.services) || !input.services.length || input.services.length > 250 ||
      !Array.isArray(input.edges) || !Array.isArray(input.candidates) || !input.candidates.length ||
      input.services.some(service => typeof service?.id !== 'string' || !Array.isArray(service.signals) ||
        service.signals.some(signal => typeof signal?.id !== 'string' || typeof signal.kind !== 'string' ||
          !sampleSeries(signal.pre) || !sampleSeries(signal.post)))) return false;
  const services = new Set(input.services.map(service => service.id));
  return services.size === input.services.length &&
    input.candidates.every(id => services.has(id)) && new Set(input.candidates).size === input.candidates.length &&
    input.edges.every(edge => Array.isArray(edge) && edge.length === 2 && edge.every(id => services.has(id)));
}

function TelemetryExplorer() {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  async function analyze(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 5 * 1024 * 1024) throw Error('Choose a telemetry JSON file up to 5 MB.');
      const input = JSON.parse(await file.text());
      if (!checkInput(input)) throw Error('Use the service, signal, edge and candidate format in the example.');
      const { weights, probabilities, threshold } = results.config;
      const ranked = diagnoseV5(input, weights);
      const bin = Math.min(99, Math.floor(100 / (1 + Math.exp(-(ranked.confidence - 1.5) / 2))));
      const probability = probabilities[bin];
      setResult({ ...ranked, probability, accepted: ranked.ranked[0]?.strength >= 2.5 && ranked.unknownScore <= .25 && probability >= threshold });
      setError('');
    } catch (failure) {
      setResult(null);
      setError(failure.message);
    }
  }
  return <section className="v5-panel">
    <h2>Explore raw telemetry</h2>
    <p>The browser evaluates the selected JSON locally. The example is generated synthetic telemetry.</p>
    <p><a href={example} download>Download synthetic example</a></p>
    <label>Select telemetry JSON <input type="file" accept=".json,application/json" onChange={analyze}/></label>
    {error && <p role="alert">{error}</p>}
    {result && <div aria-live="polite">
      <h3>{result.accepted ? 'Diagnosis accepted' : 'Diagnosis withheld'}</h3>
      <p>Synthetic-policy score {percent(result.probability)}</p>
      <ol>{result.ranked.slice(0, 10).map(row => <li key={row.id}><strong>{row.id}</strong> · {row.score.toFixed(2)} · {row.evidence.join(', ') || 'No supporting measurements'}</li>)}</ol>
    </div>}
  </section>;
}

export default function BenchmarkV5() {
  const [split, setSplit] = useState('challenge');
  const data = results.evaluation[split];
  const line = data.riskCoverage.map(({ coverage, risk }) => (40 + coverage * 520) + ',' + (210 - risk * 185)).join(' ');
  return <main id="main" className="v5-benchmark">
    <h1>V5 synthetic benchmark</h1>
    <p>{results.totalGenerated.toLocaleString('en-US')} generated cases across {results.distinctFamilies.toLocaleString('en-US')} families. The final, shift and adversarial evaluations use 275,000 of those cases.</p>
    <section className="v5-panel">
      <h2>Synthetic evaluation</h2>
      <label>Evaluation split <select value={split} onChange={event => setSplit(event.target.value)}>
        {Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <div className="v5-metrics">
        <div>Cases <strong>{data.count.toLocaleString('en-US')}</strong></div>
        <div>Top-1 among listed causes <strong>{percent(data.top1)}</strong></div>
        <div>Selective accuracy <strong>{percent(data.selectiveAccuracy)}</strong></div>
        <div>Coverage <strong>{percent(data.coverage)}</strong></div>
      </div>
      <p>{data.correctAccepted.toLocaleString('en-US')} of {data.accepted.toLocaleString('en-US')} accepted diagnoses were correct.</p>
      <h3>Risk and coverage</h3>
      <svg viewBox="0 0 586 245" role="img" aria-label="Risk versus coverage">
        {[0, .25, .5, .75, 1].map(tick => <g key={tick} fill="currentColor" fontSize="12">
          <line x1="40" x2="560" y1={210 - tick * 185} y2={210 - tick * 185} stroke="currentColor" opacity=".12"/>
          <text x="2" y={214 - tick * 185}>{Math.round(tick * 100)}%</text>
          <text x={40 + tick * 520} y="233" textAnchor="middle">{Math.round(tick * 100)}%</text>
        </g>)}
        <polyline points={line} fill="none" stroke="var(--peach)" strokeWidth="3"/>
      </svg>
    </section>
    <TelemetryExplorer/>
  </main>;
}
