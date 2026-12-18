import { Router } from 'express';
import mongoose from 'mongoose';
import { Investigation } from '../models/Investigation.js';
import { createInvestigation, updateInvestigation } from '../schemas.js';
import { evidenceInput, hypothesisInput, deploymentInput, recoveryInput } from '../schemas.js';
import { randomUUID } from 'node:crypto';
import { coverage } from '../domain/coverage.js';
import { conflicts } from '../domain/conflicts.js';
import { classifyRecovery, aggregateRecovery } from '../domain/recovery.js';
import { handoff } from '../domain/handoff.js';
import { verifyCommit } from '../services/github.js';
import { correlate } from '../domain/correlation.js';
import { rankHypotheses } from '../domain/hypotheses.js';
import { evidenceGraph } from '../domain/graph.js';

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

async function findOne(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  return Investigation.findById(id);
}

investigations.get('/', async (request, response) => {
  const filter = {};
  for (const key of ['service', 'environment', 'status']) if (request.query[key]) filter[key] = request.query[key];
  response.json(await Investigation.find(filter).sort({ updatedAt: -1 }));
});

investigations.post('/', async (request, response) => {
  const item = await Investigation.create(validate(createInvestigation, request.body));
  response.status(201).json(item);
});

investigations.get('/:id', async (request, response) => {
  const item = await findOne(request.params.id);
  if (!item) return response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Investigation not found' } });
  response.json(item);
});

investigations.patch('/:id', async (request, response) => {
  const item = await findOne(request.params.id);
  if (!item) return response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Investigation not found' } });
  Object.assign(item, validate(updateInvestigation, request.body));
  await item.save();
  response.json(item);
});

async function withItem(request, response, action) {
  const item = await findOne(request.params.id);
  if (!item) return response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Investigation not found' } });
  return action(item);
}

investigations.post('/:id/evidence', async (request, response) => withItem(request, response, async (item) => {
  const evidence = { id: randomUUID(), ...validate(evidenceInput, request.body) };
  item.evidence.push(evidence);
  item.markModified('evidence');
  await item.save();
  response.status(201).json(evidence);
}));

investigations.post('/:id/hypotheses', async (request, response) => withItem(request, response, async (item) => {
  const hypothesis = { id: randomUUID(), ...validate(hypothesisInput, request.body), verified: false };
  const known = new Set(item.evidence.map((entry) => entry.id));
  if ([...hypothesis.supportingEvidenceIds, ...hypothesis.contradictingEvidenceIds].some((id) => !known.has(id))) return response.status(400).json({ error: { code: 'INVALID_EVIDENCE_REFERENCE', message: 'Hypothesis references unknown evidence' } });
  item.hypotheses.push(hypothesis);
  item.markModified('hypotheses');
  await item.save();
  response.status(201).json(hypothesis);
}));

investigations.post('/:id/deployments', async (request, response) => withItem(request, response, async (item) => {
  const input = validate(deploymentInput, request.body);
  const verification = await verifyCommit(input);
  const deployment = { id: randomUUID(), ...input, verification: { ...verification, checkedAt: new Date().toISOString() } };
  item.deployments.push(deployment);
  item.markModified('deployments');
  await item.save();
  response.status(201).json(deployment);
}));

investigations.post('/:id/recovery', async (request, response) => withItem(request, response, async (item) => {
  const input = validate(recoveryInput, request.body);
  const known = new Set(item.evidence.map((entry) => entry.id));
  if (input.evidenceIds.some((id) => !known.has(id))) return response.status(400).json({ error: { code: 'INVALID_EVIDENCE_REFERENCE', message: 'Recovery references unknown evidence' } });
  const result = { id: randomUUID(), ...input, ...classifyRecovery(input, item) };
  item.recovery.push(result);
  item.markModified('recovery');
  await item.save();
  response.status(201).json(result);
}));

investigations.get('/:id/analysis', async (request, response) => withItem(request, response, (item) => response.json({ coverage: coverage(item), conflicts: conflicts(item), codeReferences: (item.deployments || []).map((entry) => ({ id: entry.id, status: entry.verification?.status || 'unknown', files: entry.verification?.files || [] })), recovery: aggregateRecovery(item) })));
investigations.get('/:id/intelligence', async (request, response) => withItem(request, response, (item) => response.json({ findings: correlate(item), hypotheses: rankHypotheses(item) })));
investigations.get('/:id/graph', async (request, response) => withItem(request, response, (item) => response.json(evidenceGraph(item))));
investigations.get('/:id/handoff', async (request, response) => withItem(request, response, (item) => response.json({ prompt: handoff(item) })));
investigations.get('/:id/export', async (request, response) => withItem(request, response, (item) => {
  if (request.query.format === 'markdown') return response.type('text/markdown').send(handoff(item));
  response.json(item);
}));
