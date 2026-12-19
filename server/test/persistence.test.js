import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/db.js';
import { Investigation } from '../src/models/Investigation.js';
import { randomUUID } from 'node:crypto';

const prefix = `Persistence test ${randomUUID()} `;
let connected = false;

describe('real MongoDB investigation persistence', () => {
  beforeAll(async () => {
    const uri = process.env.MONGODB_TEST_URI;
    if (!uri || !/(^|_)fixrelay_test$/.test(new URL(uri).pathname.slice(1))) throw new Error('MONGODB_TEST_URI must target a fixrelay_test database');
    const isolated = new URL(uri);
    isolated.pathname += '_api_' + randomUUID().replaceAll('-', '');
    await connectDatabase(isolated.toString());
    connected = true;
  });
  afterAll(async () => {
    if (connected) await Investigation.deleteMany({ title: new RegExp('^' + prefix) });
    await disconnectDatabase();
  });

  it('creates, edits, filters, and reloads an investigation', async () => {
    const title = prefix + 'basic workflow';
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

  it('atomically appends concurrent observations and scopes retry keys to one investigation', async () => {
    const make = (suffix) => request(app).post('/api/investigations').send({ title: prefix + suffix, service: 'checkout', environment: 'staging' });
    const created = await make('atomic append');
    const other = await make('retry isolation');
    const path = '/api/investigations/' + created.body._id;
    const payload = { source: 'collector', service: 'checkout', environment: 'staging', observedAt: '2025-01-01T08:00:00Z', provenance: 'isolated test', type: 'log', payload: { message: 'sample' } };
    const send = (key, input = payload, endpoint = path) => request(app).post(endpoint + '/evidence').set('Idempotency-Key', key).send(input);
    const replies = await Promise.all([send('retry'), send('retry'), ...Array.from({ length: 8 }, (_, i) => send('distinct-' + i))]);
    expect(replies.map((r) => r.status).sort()).toEqual([200, ...Array(9).fill(201)]);
    expect(replies[0].body.id).toBe(replies[1].body.id);
    expect((await send('retry', { ...payload, payload: { message: 'different' } })).status).toBe(409);
    expect((await send('retry', payload, '/api/investigations/' + other.body._id)).status).toBe(201);
    const saved = await request(app).get(path);
    expect(saved.body.evidence).toHaveLength(9);
    const tooEarly = await request(app).get(path + '/replay').query({ at: '2025-01-01T09:00:00Z' });
    expect(tooEarly.body.evidence).toEqual([]);
    const latest = await request(app).get(path + '/replay').query({ exclude: replies[0].body.id });
    expect(latest.body.evidence).toHaveLength(8);
    expect((await request(app).get(path)).body.evidence).toHaveLength(9);
  });

  it('persists a linked deployment degradation hypothesis and derives intelligence', async () => {
    const created = await request(app).post('/api/investigations').send({ title: prefix + 'intelligence', service: 'checkout', environment: 'staging', synthetic: true });
    const id = created.body._id;
    const add = (type, observedAt, payload) => request(app).post(`/api/investigations/${id}/evidence`).send({ source: 'synthetic', service: 'checkout', environment: 'staging', observedAt, provenance: 'fixture', type, payload });
    const deploy = await add('deploy', '2026-01-01T10:00:00.000Z', { revision: 'demo' });
    const metric = await add('metric', '2026-01-01T10:10:00.000Z', { name: 'error_rate', value: 8, baseline: 1, unit: '%', window: '10m' });
    const log = await add('log', '2026-01-01T10:05:00.000Z', { message: 'New process rejects the existing request format' });
    const hypothesis = await request(app).post(`/api/investigations/${id}/hypotheses`).send({ text: 'Deploy regression', service: 'checkout', environment: 'staging', supportingEvidenceIds: [deploy.body.id, metric.body.id, log.body.id] });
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
    const created = await request(app).post('/api/investigations').send({ title: prefix + 'evidence', service: 'checkout', environment: 'staging' });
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

  it('persists and reloads a recovery assessment grounded in cited window samples', async () => {
    const scope = { service: 'checkout', environment: 'staging' };
    const created = await request(app).post('/api/investigations').send({ title: prefix + 'verified recovery', ...scope });
    const path = '/api/investigations/' + created.body._id;
    const evidenceIds = [];
    for (const [hour, window, value] of [[9, 'baseline', 1], [10, 'degraded', 8], [11, 'post', 1]]) {
      for (let minute = 0; minute < 5; minute++) {
        const added = await request(app).post(path + '/evidence').send({ ...scope, type: 'metric', source: 'monitor', provenance: 'isolated API test', observedAt: new Date(Date.UTC(2025, 0, 1, hour, minute)).toISOString(), payload: { name: 'errors', unit: '%', window, value } });
        expect(added.status).toBe(201);
        evidenceIds.push(added.body.id);
      }
    }
    const inputs = { ...scope, metric: 'errors', unit: '%', threshold: 2, direction: 'below', baselineWindow: 'baseline', beforeWindow: 'degraded', afterWindow: 'post', evidenceIds };
    const assessed = await request(app).post(path + '/recovery').send(inputs);
    expect(assessed.status).toBe(201);
    expect(assessed.body).toMatchObject({ classification: 'pass', counts: { baseline: 5, degraded: 5, after: 5 }, evidenceIds });
    const reloaded = await request(app).get(path);
    expect(reloaded.body.recovery[0]).toMatchObject(inputs);
    const analysis = await request(app).get(path + '/analysis');
    expect(analysis.body.recovery).toMatchObject({ verified: true, classification: 'pass' });
    const handoff = await request(app).get(path + '/handoff');
    expect(handoff.body.evidenceReferences).toEqual(expect.arrayContaining(evidenceIds));
    expect(handoff.body.evidenceReferences.every((id) => evidenceIds.includes(id))).toBe(true);
    expect(handoff.body.prompt).toContain('Rollback conditions');
  });
});
