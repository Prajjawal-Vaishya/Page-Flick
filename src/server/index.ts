import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { createServer, getServerPort } from '@devvit/web/server';
import { apiRoutes } from './routes/api';
import { internalRoutes } from './routes/internal';

const app = new Hono();

app.route('/api', apiRoutes);
app.route('/internal', internalRoutes);

app.get('/health', (c) => c.json({ ok: true }));

serve({
  fetch: app.fetch,
  createServer,
  port: getServerPort(),
});
