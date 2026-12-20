import { Router } from 'express';
import mongoose from 'mongoose';
import { Investigation } from '../models/Investigation.js';
import { createInvestigation, updateInvestigation } from '../schemas.js';
import { evidenceInput, hypothesisInput, deploymentInput, recoveryInput } from '../schemas.js';
import { createHash, randomUUID } from 'node:crypto';
import { coverage } from '../domain/coverage.js';
import { conflicts } from '../domain/conflicts.js';
import { classifyRecovery, aggregateRecovery } from '../domain/recovery.js';
import { buildHandoff } from '../domain/handoff.js';
import { verifyCommit } from '../services/github.js';
import { correlate } from '../domain/correlation.js';
import { counterfactualRanking } from '../domain/hypotheses.js';
import { diagnose, nextEvidence } from '../domain/intelligence.js';
import { evidenceGraph } from '../domain/graph.js';
import { reconstruct } from '../domain/replay.js';

export const investigations = Router();

function validate(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) {
    const error = new Error('Invalid request');
    error.status = 400;
    error.details = result.error.issues;
    throw error;
  }
  return result.data;
}

const scope = (request) => request.workspace ? { workspaceId: request.workspace.id, expiresAt: { $gt: new Date() } } : { workspaceId: { $exists: false } };

async function findOne(request) {
  const id = request.params.id;
  if (!mongoose.isValidObjectId(id)) return null;
  return Investigation.findOne({ _id: id, ...scope(request) });
}

investigations.get('/', async (request, response) => {
  const filter = scope(request);
  for (const key of ['service', 'environment', 'status']) {
    if (request.query[key] === undefined) continue;
    if (typeof request.query[key] !== 'string') return response.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Filters must be single strings' } });
    filter[key] = request.query[key];
  }
  response.json(await Investigation.find(filter).sort({ updatedAt: -1 }));
});

investigations.post('/', async (request, response) => {
  const input = validate(createInvestigation, request.body);
  const item = await Investigation.create({ ...input, ...(request.workspace ? { workspaceId: request.workspace.id, expiresAt: request.workspace.expiresAt } : {}) });
  const { workspaceId, expiresAt, ...publicItem } = item.toObject();
  void workspaceId; void expiresAt;
  response.status(201).json(publicItem);
});

investigations.get('/:id', async (request, response) => {
  const item = await findOne(request);
  if (!item) return response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Investigation not found' } });
  response.json(item);
});

investigations.patch('/:id', async (request, response) => {
  const patch = validate(updateInvestigation, request.body);
  const item = mongoose.isValidObjectId(request.params.id) && await Investigation.findOneAndUpdate({ _id: request.params.id, ...scope(request) }, { $set: patch }, { returnDocument: 'after' });
  if (!item) return response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Investigation not found' } });
  response.json(item);
});

function operation(request, input) {
  const key = request.get('Idempotency-Key');
  if (!key) return {};
  if (!/^[A-Za-z0-9_.-]{1,128}$/.test(key)) {
    const error = new Error('Invalid Idempotency-Key');
    error.status = 400;
    throw error;
  }
  const hash = (value) => createHash('sha256').update(value).digest('hex');
  const canonical = (_key, value) => value && typeof value === 'object' && !Array.isArray(value) ?
    Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]])) : value;
  return { operationKey: hash(key), operationInput: hash(JSON.stringify(input, canonical)) };
}

function sendRecord(response, record, status) {
  const { operationKey, operationInput, ...publicRecord } = record;
  if (operationKey && operationInput && status === 200) response.set('Idempotency-Replayed', 'true');
  return response.status(status).json(publicRecord);
}

function existingRecord(response, prior, operationState) {
  if (prior.operationInput === operationState.operationInput) return sendRecord(response, prior, 200);
  return response.status(409).json({ error: { code: 'IDEMPOTENCY_CONFLICT', message: 'Idempotency key was already used with different data' } });
}

async function append(request, response, item, field, input, preparation = () => ({})) {
  const identity = operation(request, input);
  const known = identity.operationKey && item[field].find((entry) => entry.operationKey === identity.operationKey);
  if (known) return existingRecord(response, known, identity);
  const record = { id: randomUUID(), ...await preparation(), ...input, ...identity, addedAt: new Date().toISOString() };
  const filter = { _id: item._id, ...scope(request) };
  const limits = { evidence: 100, hypotheses: 30, deployments: 10, recovery: 20 };
  if (request.workspace) filter[`${field}.${limits[field] - 1}`] = { $exists: false };
  if (identity.operationKey) filter[field + '.operationKey'] = { $ne: identity.operationKey };
  const result = await Investigation.updateOne(filter, { $push: { [field]: record } });
  if (result.matchedCount) return sendRecord(response, record, 201);
  const reloaded = await findOne(request);
  const prior = identity.operationKey && reloaded?.[field].find((entry) => entry.operationKey === identity.operationKey);
  if (prior) return existingRecord(response, prior, identity);
  if (request.workspace && reloaded) return response.status(429).json({ error: { code: 'WORKSPACE_LIMIT', message: 'Investigation record limit reached' } });
  return response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Investigation not found' } });
}

async function withItem(request, response, action) {
  const item = await findOne(request);
  if (!item) return response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Investigation not found' } });
  return action(item);
}

investigations.post('/:id/evidence', async (request, response) => withItem(request, response, async (item) => {
  return append(request, response, item, 'evidence', validate(evidenceInput, request.body));
}));

investigations.post('/:id/hypotheses', async (request, response) => withItem(request, response, async (item) => {
  const hypothesis = validate(hypothesisInput, request.body);
  const known = new Set(item.evidence.map((entry) => entry.id));
  if ([...hypothesis.supportingEvidenceIds, ...hypothesis.contradictingEvidenceIds].some((id) => !known.has(id))) return response.status(400).json({ error: { code: 'INVALID_EVIDENCE_REFERENCE', message: 'Hypothesis references unknown evidence' } });
  return append(request, response, item, 'hypotheses', hypothesis, () => ({ verified: false }));
}));

investigations.post('/:id/deployments', async (request, response) => withItem(request, response, async (item) => {
  const input = validate(deploymentInput, request.body);
  return append(request, response, item, 'deployments', input, async () => ({ verification: { ...await verifyCommit(input), checkedAt: new Date().toISOString() } }));
}));

investigations.post('/:id/recovery', async (request, response) => withItem(request, response, async (item) => {
  const input = validate(recoveryInput, request.body);
  const known = new Set(item.evidence.map((entry) => entry.id));
  if (input.evidenceIds.some((id) => !known.has(id))) return response.status(400).json({ error: { code: 'INVALID_EVIDENCE_REFERENCE', message: 'Recovery references unknown evidence' } });
  return append(request, response, item, 'recovery', input, () => classifyRecovery(input, item, { sparse: true, adaptive: true }));
}));

const assessment = (item) => aggregateRecovery(item, { sparse: true, adaptive: true });
function intelligenceHandoff(item) {
  const ranking = diagnose(item);
  return buildHandoff(item, { ranking, acquisition: nextEvidence(item, ranking), recovery: assessment(item) });
}

investigations.get('/:id/analysis', async (request, response) => withItem(request, response, (item) => response.json({ coverage: coverage(item), conflicts: conflicts(item), codeReferences: (item.deployments || []).map((entry) => ({ id: entry.id, status: entry.verification?.status || 'unknown', files: entry.verification?.files || [] })), recovery: assessment(item) })));
investigations.get('/:id/intelligence', async (request, response) => withItem(request, response, (item) => {
  const hypotheses = diagnose(item);
  return response.json({ findings: correlate(item), hypotheses, acquisition: nextEvidence(item, hypotheses) });
}));
investigations.get('/:id/counterfactuals', async (request, response) => withItem(request, response, (item) => response.json(counterfactualRanking(item.toObject(), 6, diagnose))));
investigations.get('/:id/replay', async (request, response) => withItem(request, response, (item) => {
  const at = request.query.at;
  const cutoff = at === undefined ? Infinity : typeof at === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(at) ? Date.parse(at) : NaN;
  if (Number.isNaN(cutoff) || (request.query.exclude !== undefined && typeof request.query.exclude !== 'string')) {
    return response.status(400).json({ error: { code: 'INVALID_REPLAY_QUERY', message: 'Use an ISO timestamp and one evidence ID' } });
  }
  return response.json(reconstruct(item.toObject(), cutoff, request.query.exclude));
}));
investigations.get('/:id/graph', async (request, response) => withItem(request, response, (item) => response.json(evidenceGraph(item))));
investigations.get('/:id/handoff', async (request, response) => withItem(request, response, (item) => response.json(intelligenceHandoff(item))));
investigations.get('/:id/export', async (request, response) => withItem(request, response, (item) => {
  if (request.query.format === 'markdown') return response.type('text/markdown').send(intelligenceHandoff(item).prompt);
  response.json(item);
}));
