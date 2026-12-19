import React from 'react';

export default function EvidenceRecommendations({ actions }) {
  if (!actions?.length) return null;
  return <section aria-label="Recommended evidence">
    <h4>Collect next</h4>
    <ol>{actions.map((action) => <li key={action.id}>
      <strong>{action.service}</strong> · {action.recommendation}
      <p>{action.reason}. Collection is manual.</p>
    </li>)}</ol>
  </section>;
}
