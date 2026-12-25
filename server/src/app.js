import express from 'express';
import cors from 'cors';
import { investigations } from './routes/investigations.js';
import { apiError, publicRequestGuard, workspaceSession } from './public-workspace.js';

export function createApp({ publicWorkspace = false, ready, origins = new Set() } = {}) {
  const app = express();
  app.disable('x-powered-by');
  if (publicWorkspace) {
    app.use(publicRequestGuard(origins));
    app.use(express.json({ limit: '32kb', verify(request, _response, buffer) { request.bodyBytes = buffer.length; } }));
    app.use(async (request, _response, next) => {
      try { await ready(request); }
      catch (error) {
        const code = ['DATABASE_CONFIGURATION', 'DATABASE_AUTHENTICATION', 'DATABASE_CONNECTION'].includes(error.code) ? error.code : 'DATABASE_UNAVAILABLE';
        return next(apiError(503, code, 'Workspace database unavailable. Please retry later.'));
      }
      return next();
    });
    app.get('/api/health', (_request, response) => response.json({ status: 'ok', database: 'connected' }));
    app.use('/api', workspaceSession);
    app.get('/api/session', (_request, response) => response.json({ status: 'ok' }));
  } else {
    app.use(cors());
    app.use(express.json());
    app.get('/api/health', (_request, response) => response.json({ status: 'ok' }));
  }
  app.use('/api/investigations', investigations);
  app.use((_request, response) => response.status(404).json({ error: { code: 'NOT_FOUND', message: 'API endpoint not found' } }));
  app.use((error, _request, response, next) => {
    void next;
    const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600 ? error.status : 500;
    const code = typeof error.code === 'string' && status !== 500 ? error.code : ({ 400: 'VALIDATION_ERROR', 413: 'PAYLOAD_TOO_LARGE' })[status] || 'INTERNAL_ERROR';
    const message = status === 500 ? 'Internal server error' : error.type === 'entity.parse.failed' ? 'Invalid JSON request' : error.message;
    response.status(status).json({ error: { code, message, ...(status === 400 && error.details ? { details: error.details } : {}) } });
  });
  return app;
}

export const app = createApp();
