import express from 'express';
import cors from 'cors';
import { investigations } from './routes/investigations.js';

export const app = express();
app.use(cors());
app.use(express.json());
app.get('/api/health', (_request, response) => response.json({ status: 'ok' }));
app.use('/api/investigations', investigations);
app.use((error, _request, response, next) => {
  void next;
  const status = error.status || 500;
  response.status(status).json({ error: { code: status === 400 ? 'VALIDATION_ERROR' : 'INTERNAL_ERROR', message: status === 500 ? 'Internal server error' : error.message, ...(error.details ? { details: error.details } : {}) } });
});
