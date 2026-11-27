import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import config from './config/index.js';
import apiRoutes from './routes/index.js';
import { errorHandler, notFoundApi } from './middleware/errorHandler.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', apiRoutes);
  app.use('/api', notFoundApi);

  // Serve the built React app; any non-API route falls back to index.html (client routing).
  const indexHtml = path.join(config.clientDist, 'index.html');
  if (fs.existsSync(indexHtml)) {
    app.use(express.static(config.clientDist, { index: false, maxAge: '1h' }));
    app.get(/^\/(?!api).*/, (req, res) => res.sendFile(indexHtml));
  } else {
    app.get('/', (req, res) => res.type('text').send('VaniLedger API is running. Build the client (cd client && npm run build) to see the app.'));
  }

  app.use(errorHandler);
  return app;
}
