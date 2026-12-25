import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDatabase, databaseConnector, disconnectDatabase } from '../src/db.js';
import { Investigation } from '../src/models/Investigation.js';
import { initializePublicWorkspace } from '../src/public-workspace.js';
import { normalizeApiUrl } from '../src/serverless.js';
import { uniqueTestDatabaseUri } from './test-database.js';
import config from '../../vercel.json' with { type: 'json' };

const origin = 'https://ninadnaik.dev';
const input = { title: 'Synthetic isolated visitor', service: 'checkout', environment: 'staging', synthetic: true };

describe('production function boundary', () => {
  it('reuses ready and concurrent connections, and retries after failure', async () => {
    const driver = { connection: { readyState: 0 } };
    driver.connect = vi.fn().mockRejectedValueOnce(new Error('unavailable')).mockImplementation(async () => { driver.connection.readyState = 1; });
    const connect = databaseConnector(driver);
    await expect(connect('test')).rejects.toThrow('unavailable');
    const values = await Promise.all([connect('test'), connect('test'), connect('test')]);
    expect(values.every((value) => value === driver.connection)).toBe(true);
    expect(await connect('test')).toBe(driver.connection);
    expect(driver.connect).toHaveBeenCalledTimes(2);
    await expect(connect('different')).rejects.toThrow('already configured');
  });

  it('routes public and function rewrite paths before SPA fallback without losing query values', () => {
    expect(config.rewrites[0].source).toBe('/fixrelay/api/:path*');
    expect(normalizeApiUrl('/fixrelay/api/investigations?service=checkout&status=open')).toBe('/api/investigations?service=checkout&status=open');
    expect(normalizeApiUrl('/api/index?__fixrelayRoute=investigations%2Fa%2Fexport&format=markdown')).toBe('/api/investigations/a/export?format=markdown');
    expect(normalizeApiUrl('/fixrelay/api/health?__fixrelayRoute=investigations')).toBe('/api/health');
  });

  it('fails closed with a structured, uncached error without exposing the connection failure', async () => {
    const app = createApp({ publicWorkspace: true, origins: new Set([origin]), ready: async () => { throw new Error('private connection details'); } });
    const response = await request(app).get('/api/health');
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('DATABASE_UNAVAILABLE');
    expect(response.text).not.toContain('private connection details');
    expect(response.headers['cache-control']).toBe('private, no-store');
  });
});

describe('anonymous public workspace on isolated MongoDB', () => {
  const app = createApp({ publicWorkspace: true, origins: new Set([origin]), ready: async () => {} });
  let first, second, legacy;
  const sessionCookie = async () => {
    const response = await request(app).get('/api/session');
    expect(response.status).toBe(200);
    expect(response.headers['set-cookie'][0]).toMatch(/HttpOnly; Secure; SameSite=Lax/);
    expect(response.headers['set-cookie'][0]).toContain('Path=/');
    return response.headers['set-cookie'][0].split(';')[0];
  };
  const call = (method, path, cookie = first) => request(app)[method]('/api' + path).set('Cookie', cookie).set('Origin', origin);

  beforeAll(async () => {
    await connectDatabase(uniqueTestDatabaseUri(process.env.MONGODB_TEST_URI, 'public'));
    await Promise.all([Investigation.init(), initializePublicWorkspace()]);
    legacy = await Investigation.create({ ...input, title: 'Existing local record' });
    first = await sessionCookie();
    second = await sessionCookie();
  });
  afterAll(async () => { await disconnectDatabase(); });

  it('persists records, excludes legacy data, scopes every read and write, and exports evidence', async () => {
    expect((await call('get', '/investigations')).body).toEqual([]);
    const created = await call('post', '/investigations').send({ ...input, workspaceId: 'forged' });
    expect(created.status).toBe(201);
    expect(created.body.workspaceId).toBeUndefined();
    const path = '/investigations/' + created.body._id;
    const evidence = await call('post', path + '/evidence').send({ ...input, source: 'collector', observedAt: '2025-01-01T08:00:00Z', provenance: 'isolated test', type: 'log', payload: { message: 'sample' } });
    expect(evidence.status).toBe(201);
    expect((await call('get', path)).body.evidence[0].id).toBe(evidence.body.id);
    expect((await call('get', '/investigations?service=checkout')).body).toHaveLength(1);
    expect((await call('get', path + '/replay')).status).toBe(200);
    expect((await call('get', path + '/export?format=markdown')).text).toContain(evidence.body.id);
    expect((await call('get', '/investigations', second)).body).toEqual([]);
    for (const suffix of ['', '/analysis', '/intelligence', '/counterfactuals', '/graph', '/replay', '/handoff', '/export?format=markdown']) {
      expect((await call('get', path + suffix, second)).status).toBe(404);
    }
    for (const suffix of ['/evidence', '/hypotheses', '/deployments', '/recovery']) {
      expect((await call('post', path + suffix, second).send({})).status).toBe(404);
    }
    expect((await call('patch', path, second).send({ status: 'resolved' })).status).toBe(404);
    expect((await call('get', '/investigations/' + legacy._id)).status).toBe(404);
    expect((await call('get', path)).body.status).toBe('open');
    expect((await call('get', path, '__Host-fixrelay_session=' + 'A'.repeat(43))).status).toBe(401);
    expect((await request(createApp()).get('/api' + path)).status).toBe(404);
  });

  it('blocks foreign origins, missing origins on mutations, large bodies and malformed JSON', async () => {
    const path = '/api/investigations';
    expect((await request(app).post(path).set('Cookie', first).send(input)).status).toBe(403);
    expect((await call('post', '/investigations').set('Origin', 'https://foreign.example').send(input)).status).toBe(403);
    expect((await request(app).get('/api/session').set('Sec-Fetch-Site', 'cross-site')).status).toBe(403);
    expect((await call('post', '/investigations').send({ title: 'x'.repeat(33000) })).status).toBe(413);
    const malformed = await call('post', '/investigations').set('Content-Type', 'application/json').send('{private-invalid');
    expect(malformed.status).toBe(400);
    expect(malformed.text).not.toContain('private-invalid');
    expect((await call('get', '/unknown')).headers['content-type']).toContain('json');
  });
});
