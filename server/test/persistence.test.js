import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/db.js';
import { Investigation } from '../src/models/Investigation.js';

describe('real MongoDB investigation persistence', () => {
  beforeAll(async () => {
    const uri = process.env.MONGODB_TEST_URI;
    if (!uri || !new URL(uri).pathname.endsWith('/fixrelay_test')) throw new Error('MONGODB_TEST_URI must target fixrelay_test');
    await connectDatabase(uri);
  });
  afterAll(async () => {
    await Investigation.deleteMany({ title: /^Persistence test / });
    await disconnectDatabase();
  });

  it('creates, edits, filters, and reloads an investigation', async () => {
    const title = `Persistence test ${Date.now()}`;
    const created = await request(app).post('/api/investigations').send({ title, service: 'checkout', environment: 'staging' });
    expect(created.status).toBe(201);
    const id = created.body._id;
    const edited = await request(app).patch(`/api/investigations/${id}`).send({ status: 'monitoring' });
    expect(edited.status).toBe(200);
    const listed = await request(app).get('/api/investigations?service=checkout&status=monitoring');
    expect(listed.body.some((item) => item._id === id)).toBe(true);
    const reloaded = await request(app).get(`/api/investigations/${id}`);
    expect(reloaded.body).toMatchObject({ title, status: 'monitoring', service: 'checkout' });
  });

  it('rejects malformed input and missing ids', async () => {
    expect((await request(app).post('/api/investigations').send({ title: '' })).status).toBe(400);
    expect((await request(app).get('/api/investigations/invalid')).status).toBe(404);
  });

  it('persists a linked deployment degradation hypothesis and derives intelligence', async () => {
    const created = await request(app).post('/api/investigations').send({ title: `Persistence test intelligence ${Date.now()}`, service: 'checkout', environment: 'staging', synthetic: true });
    const id = created.body._id;
    const add = (type, observedAt, payload) => request(app).post(`/api/investigations/${id}/evidence`).send({ source: 'synthetic', service: 'checkout', environment: 'staging', observedAt, provenance: 'fixture', type, payload });
    const deploy = await add('deploy', '2026-01-01T10:00:00.000Z', { revision: 'demo' });
    const metric = await add('metric', '2026-01-01T10:10:00.000Z', { name: 'error_rate', value: 8, baseline: 1, unit: '%', window: '10m' });
    const hypothesis = await request(app).post(`/api/investigations/${id}/hypotheses`).send({ text: 'Deploy regression', service: 'checkout', environment: 'staging', supportingEvidenceIds: [deploy.body.id, metric.body.id] });
    expect(hypothesis.status).toBe(201);
    expect((await request(app).post(`/api/investigations/${id}/hypotheses`).send({ text: 'Invalid', supportingEvidenceIds: ['missing'] })).status).toBe(400);
    const intelligence = await request(app).get(`/api/investigations/${id}/intelligence`);
    expect(intelligence.body.findings.map((entry) => entry.type)).toContain('temporal-association');
    expect(intelligence.body.hypotheses.abstain).toBe(false);
    const graph = await request(app).get(`/api/investigations/${id}/graph`);
    expect(graph.body.edges.some((edge) => edge.type === 'supports' && edge.evidenceIds.includes(metric.body.id))).toBe(true);
    const reloaded = await request(app).get(`/api/investigations/${id}`);
    expect(reloaded.body.hypotheses[0].supportingEvidenceIds).toContain(metric.body.id);
  });

  it('persists stable evidence IDs, analysis, and handoff export', async () => {
    const created = await request(app).post('/api/investigations').send({ title: `Persistence test evidence ${Date.now()}`, service: 'checkout', environment: 'staging' });
    const id = created.body._id;
    const entry = { source: 'synthetic', service: 'checkout', environment: 'staging', observedAt: new Date().toISOString(), provenance: 'scenario 1', type: 'metric', payload: { name: 'errors', value: 5, unit: '%', window: '10m' } };
    const added = await request(app).post(`/api/investigations/${id}/evidence`).send(entry);
    expect(added.status).toBe(201);
    expect(added.body.id).toBeTruthy();
    const loaded = await request(app).get(`/api/investigations/${id}`);
    expect(loaded.body.evidence[0].id).toBe(added.body.id);
    const analysis = await request(app).get(`/api/investigations/${id}/analysis`);
    expect(analysis.body.coverage.missing).toContain('log');
    const exported = await request(app).get(`/api/investigations/${id}/export?format=markdown`);
    expect(exported.text).toContain(added.body.id);
  });
});
