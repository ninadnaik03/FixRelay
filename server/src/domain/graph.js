import { correlate } from './correlation.js';
import { dependencyEdges, observationIndex } from './observations.js';

export function evidenceGraph(item) {
  const nodes = [{ id: 'investigation', type: 'investigation', label: item.title }, { id: `service:${item.service}:${item.environment}`, type: 'service', label: `${item.service} / ${item.environment}` }];
  const edges = [];
  edges.push({ from: 'investigation', to: `service:${item.service}:${item.environment}`, type: 'observed', evidenceIds: [], reason: 'Investigation scope' });
  for (const entry of item.evidence || []) {
    nodes.push({ id: `evidence:${entry.id}`, type: 'evidence', label: entry.type });
    edges.push({ from: 'investigation', to: `evidence:${entry.id}`, type: 'observed', evidenceIds: [entry.id], reason: 'Recorded observation' });
  }
  const nodeIds = new Set(nodes.map((node) => node.id));
  const { distinct } = observationIndex(item.evidence);
  for (const edge of dependencyEdges(distinct, item.environment)) {
    const serviceNode = (service) => `service:${service}:${item.environment}`;
    for (const service of [edge.from, edge.to]) {
      if (nodeIds.has(serviceNode(service))) continue;
      nodes.push({ id: serviceNode(service), type: 'service', label: `${service} / ${item.environment}` });
      nodeIds.add(serviceNode(service));
    }
    edges.push({ from: serviceNode(edge.from), to: serviceNode(edge.to), type: 'dependency', evidenceIds: [edge.evidenceId], reason: 'Trace records a call to the peer service' });
  }
  for (const entry of item.hypotheses || []) {
    nodes.push({ id: `hypothesis:${entry.id}`, type: 'hypothesis', label: entry.text });
    for (const [field, type] of [['supportingEvidenceIds', 'supports'], ['contradictingEvidenceIds', 'contradicts']]) for (const id of entry[field] || []) edges.push({ from: `evidence:${id}`, to: `hypothesis:${entry.id}`, type, evidenceIds: [id], reason: `Explicit ${type} link` });
  }
  for (const entry of item.deployments || []) {
    nodes.push({ id: `deployment:${entry.id}`, type: 'deployment', label: `${entry.owner}/${entry.repo}@${entry.sha}` });
    if (entry.verification?.status === 'verified') nodes.push({ id: `commit:${entry.sha}`, type: 'verified-commit', label: entry.sha });
    if (entry.verification?.status === 'verified') edges.push({ from: `deployment:${entry.id}`, to: `commit:${entry.sha}`, type: 'observed', evidenceIds: [], reason: 'GitHub verified commit identity' });
    if (entry.verification?.status === 'verified') for (const file of entry.verification.files || []) {
      const fileId = `file:${entry.owner}/${entry.repo}:${file.filename}`;
      if (!nodeIds.has(fileId)) {
        nodes.push({ id: fileId, type: 'changed-file', label: file.filename });
        nodeIds.add(fileId);
      }
      edges.push({ from: `commit:${entry.sha}`, to: fileId, type: 'observed', evidenceIds: [], reason: 'GitHub reported changed file' });
    }
  }
  for (const entry of item.recovery || []) {
    nodes.push({ id: `recovery:${entry.id}`, type: 'recovery', label: `${entry.metric}: ${entry.classification}` });
    edges.push({ from: 'investigation', to: `recovery:${entry.id}`, type: 'observed', evidenceIds: entry.evidenceIds || [], reason: 'Recorded recovery assessment' });
  }
  for (const finding of correlate(item, { distinct, temporalOnly: true })) {
    edges.push({ from: `evidence:${finding.evidenceIds[0]}`, to: `evidence:${finding.evidenceIds[1]}`, type: 'inferred', evidenceIds: finding.evidenceIds, reason: finding.reason });
  }
  return { nodes: nodes.sort((a, b) => a.id.localeCompare(b.id)), edges: edges.sort((a, b) => `${a.from}:${a.to}`.localeCompare(`${b.from}:${b.to}`)) };
}
