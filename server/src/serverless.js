import { createApp } from './app.js';
import { connectDatabase } from './db.js';
import { Investigation } from './models/Investigation.js';
import { initializePublicWorkspace } from './public-workspace.js';

let initialized;
export async function readyProductionDatabase(request) {
  const uri = process.env.MONGODB_URI;
  const unavailable = (code) => Object.assign(new Error('Workspace database unavailable'), { code });
  let endpoint;
  try { endpoint = new URL(uri); } catch { throw unavailable('DATABASE_CONFIGURATION'); }
  if (endpoint.protocol !== 'mongodb+srv:' || endpoint.hostname !== 'fixrelay.eay6oka.mongodb.net' || endpoint.pathname !== '/fixrelay') throw unavailable('DATABASE_CONFIGURATION');
  let connection;
  try { connection = await connectDatabase(uri); }
  catch (error) { throw unavailable(error.code === 18 ? 'DATABASE_AUTHENTICATION' : 'DATABASE_CONNECTION'); }
  if (connection.name !== 'fixrelay') throw unavailable('DATABASE_CONFIGURATION');
  if (!initialized) {
    initialized = Promise.all([Investigation.init(), initializePublicWorkspace()]).catch((error) => { initialized = undefined; throw error; });
  }
  await initialized;
  if (request?.path === '/api/health') await connection.db.command({ ping: 1 }, { timeoutMS: 5000 });
  return connection;
}

export function normalizeApiUrl(raw) {
  const url = new URL(raw, 'https://fixrelay.invalid');
  if (url.pathname === '/fixrelay/api' || url.pathname.startsWith('/fixrelay/api/')) url.pathname = url.pathname.slice('/fixrelay'.length);
  else if (url.pathname === '/api/index') {
    const route = url.searchParams.get('__fixrelayRoute');
    if (route !== null && /^[A-Za-z0-9_/-]*$/.test(route)) url.pathname = '/api/' + route;
  }
  url.searchParams.delete('__fixrelayRoute');
  return url.pathname + url.search;
}

const origins = new Set(['https://ninadnaik.dev', 'https://www.ninadnaik.dev', 'https://fixrelay-public.vercel.app']);
if (process.env.VERCEL_URL) origins.add('https://' + process.env.VERCEL_URL);
const publicApp = createApp({ publicWorkspace: true, origins, ready: readyProductionDatabase });

export default function handler(request, response) {
  request.url = normalizeApiUrl(request.url);
  return publicApp(request, response);
}
