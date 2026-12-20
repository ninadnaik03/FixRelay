import { createHash, randomBytes } from 'node:crypto';
import mongoose from 'mongoose';

const COOKIE = '__Host-fixrelay_session';
const LIFETIME = 7 * 24 * 60 * 60 * 1000;
const sessionSchema = new mongoose.Schema({
  _id: String,
  expiresAt: { type: Date, required: true },
  writes: { type: Number, default: 0 },
  bytes: { type: Number, default: 0 },
  investigations: { type: Number, default: 0 }
});
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
const quotaSchema = new mongoose.Schema({ _id: String, expiresAt: Date, count: Number });
quotaSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
const Session = mongoose.model('WorkspaceSession', sessionSchema);
const Quota = mongoose.model('WorkspaceQuota', quotaSchema);

export function apiError(status, code, message) {
  return Object.assign(new Error(message), { status, code });
}

export function publicRequestGuard(origins) {
  return (request, response, next) => {
    response.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    const origin = request.get('Origin');
    const read = ['GET', 'HEAD'].includes(request.method);
    if (request.get('Sec-Fetch-Site') === 'cross-site' || (origin && !origins.has(origin)) || (!read && !origins.has(origin))) {
      return next(apiError(403, 'ORIGIN_NOT_ALLOWED', 'Workspace requests must originate from the application'));
    }
    return next();
  };
}

export async function initializePublicWorkspace() {
  await Promise.all([Session.init(), Quota.init()]);
}

const digest = (token) => createHash('sha256').update(token).digest('hex');
function cookieToken(request) {
  const matches = (request.get('Cookie') || '').split(';').map((part) => part.trim()).filter((part) => part.startsWith(COOKIE + '='));
  if (matches.length !== 1) return null;
  const token = matches[0].slice(COOKIE.length + 1);
  return /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
}

async function createSession(response) {
  const now = Date.now();
  const day = Math.floor(now / 86400000);
  const filter = { _id: String(day), count: { $lt: 25 } };
  const update = { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((day + 2) * 86400000) } };
  let quota;
  try { quota = await Quota.findOneAndUpdate(filter, update, { upsert: true, returnDocument: 'after' }); }
  catch (error) {
    if (error.code !== 11000) throw error;
    quota = await Quota.findOneAndUpdate(filter, update, { returnDocument: 'after' });
  }
  if (!quota) throw apiError(429, 'WORKSPACE_CAPACITY', 'Daily anonymous workspace capacity reached. Please try tomorrow.');
  const token = randomBytes(32).toString('base64url');
  const session = await Session.create({ _id: digest(token), expiresAt: new Date(now + LIFETIME) });
  response.cookie(COOKIE, token, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: LIFETIME });
  return session;
}

export async function workspaceSession(request, response, next) {
  const token = cookieToken(request);
  const now = new Date();
  let session = token && await Session.findOne({ _id: digest(token), expiresAt: { $gt: now } });
  if (!session && request.method === 'GET' && ['/session', '/investigations', '/investigations/'].includes(request.path)) session = await createSession(response);
  if (!session) throw apiError(401, 'WORKSPACE_SESSION_REQUIRED', 'Workspace session expired or missing. Refresh the workspace to start a session.');
  request.workspace = { id: session._id, expiresAt: session.expiresAt };
  if (['GET', 'HEAD'].includes(request.method)) return next();

  // Bound lifetime storage/work across replicas. Reserve the maximum bounded GitHub response as well.
  const bytes = (request.bodyBytes || 0) + (request.path.endsWith('/deployments') ? 100000 : 1024);
  const create = request.method === 'POST' && ['/investigations', '/investigations/'].includes(request.path);
  const filter = { _id: session._id, expiresAt: { $gt: now }, writes: { $lt: 250 }, bytes: { $lte: 1000000 - bytes } };
  if (create) filter.investigations = { $lt: 5 };
  const result = await Session.updateOne(filter, { $inc: { writes: 1, bytes, investigations: Number(create) } });
  if (!result.matchedCount) throw apiError(429, 'WORKSPACE_LIMIT', 'Anonymous workspace storage or operation limit reached.');
  return next();
}
