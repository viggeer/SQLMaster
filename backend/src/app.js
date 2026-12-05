import express from 'express';
import pinoHttp from 'pino-http';

import { createHealthRouter } from './routes/health-routes.js';

export function createApp({ logger, sequelize }) {
  const app = express();

  app.locals.sequelize = sequelize;
  app.use(pinoHttp({ logger }));
  app.use(express.json());
  app.use('/api', createHealthRouter());

  return app;
}
