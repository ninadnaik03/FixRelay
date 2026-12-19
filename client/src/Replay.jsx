import React, { useEffect, useState } from 'react';
import EvidenceRecommendations from './EvidenceRecommendations.jsx';

export default function Replay({ investigationId }) {
  const [snapshot, setSnapshot] = useState(null);
  const [checkpoints, setCheckpoints] = useState([]);
  const [index, setIndex] = useState(null);
  const [excluded, setExcluded] = useState('');
  const [failure, setFailure] = useState('');
  const at = index === null ? null : checkpoints[index];
  const query = new URLSearchParams();
  if (at) query.set('at', at);
  if (excluded) query.set('exclude', excluded);
  const path = '/api/investigations/' + investigationId + '/replay?' + query.toString();
  useEffect(() => {
    const controller = new AbortController();
    fetch(path, { signal: controller.signal }).then((response) => {
      if (!response.ok) throw new Error('Could not load this replay step.');
      return response.json();
    }).then((data) => {
      if (controller.signal.aborted) return;
      setCheckpoints(data.checkpoints);
      setSnapshot({ path, data });
      setFailure('');
    }).catch((error) => { if (!controller.signal.aborted) setFailure(error.message); });
    return () => controller.abort();
  }, [path]);
  const data = snapshot?.path === path ? snapshot.data : null;
  const cursor = index ?? Math.max(0, checkpoints.length - 1);
  return <section aria-label="Incident replay">
    <h3>Incident replay</h3>
    <p>Reconstructed from available records. Older hypotheses and assessments with no saved timestamp appear at the final step.</p>
    {checkpoints.length > 0 && <div className="replay-controls">
      <label className="field"><span>Replay time</span>
        <input type="range" min="0" max={Math.max(0, checkpoints.length - 1)} value={cursor}
          onChange={(event) => { setIndex(Number(event.target.value)); setExcluded(''); }}
          aria-valuetext={new Date(checkpoints[cursor]).toLocaleString()}/>
      </label>
      <p>{at ? new Date(at).toLocaleString() : 'Latest available records'} · {cursor + 1} of {checkpoints.length}</p>
      <div className="actions">
        <button disabled={cursor === 0} onClick={() => { setIndex(cursor - 1); setExcluded(''); }}>Earlier</button>
        <button disabled={cursor >= checkpoints.length - 1} onClick={() => { setIndex(cursor + 1); setExcluded(''); }}>Later</button>
        <button onClick={() => { setIndex(null); setExcluded(''); }}>Reset replay</button>
      </div>
    </div>}
    {failure && <p role="alert">{failure}</p>}
    {!data && !failure && <p role="status">Loading replay step…</p>}
    {data && <>
      <label className="field"><span>Temporarily exclude observation</span>
        <select value={excluded} onChange={(event) => setExcluded(event.target.value)}>
          <option value="">Include all observations</option>
          {data.availableEvidence.map((e) => <option key={e.id} value={e.id}>{e.type} · {e.source} · {e.id.slice(0, 8)}</option>)}
        </select>
      </label>
      <p>{data.evidence.length} available {data.evidence.length === 1 ? 'observation' : 'observations'}.</p>
      <p>{data.ranking.abstain ? 'Recommendation withheld: ' + data.ranking.reason : 'Leading hypothesis: ' + data.ranking.ranked[0]?.text}</p>
      <EvidenceRecommendations actions={data.acquisition}/>
      <p>Recovery at this step: <strong>{data.recovery.classification}</strong> · {data.recovery.reason}</p>
      {!!data.ranking.ranked.length && <ol>{data.ranking.ranked.map((entry) => <li key={entry.id}>
        <strong>{entry.text}</strong> · {entry.score} evidence points
        {!!entry.contributions.length && <ul>{entry.contributions.map((part, index) => <li key={index}>{part.points} · {part.reason} <code>{part.evidenceIds.join(', ')}</code></li>)}</ul>}
      </li>)}</ol>}
      <details><summary>Available observations</summary>{data.evidence.map((e) => <p key={e.id}>{e.type} · {e.source} <code>{e.id}</code></p>)}</details>
    </>}
  </section>;
}
