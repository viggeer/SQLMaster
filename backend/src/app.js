import cookieParser from 'cookie-parser';
import express from 'express';
import pinoHttp from 'pino-http';

import { errorHandler, notFoundHandler } from './middleware/errors.js';
import { createAuthRouter } from './routes/auth-routes.js';
import { createContentRouter } from './routes/content-routes.js';
import { createHealthRouter } from './routes/health-routes.js';
import { createUserRouter } from './routes/user-routes.js';

export function createApp({ logger, sequelize, config, models }) {
  const app = express();

  app.locals.sequelize = sequelize;
  app.locals.config = config;
  app.locals.models = models;
  app.use(pinoHttp({ logger }));
  app.use(express.json());
  app.use(cookieParser());
  if (config && models) {
    app.use('/api/auth', createAuthRouter({ config, models }));
    app.use('/api/users', createUserRouter({ config, models }));
    app.use('/api', createContentRouter({ config, models }));
  }
  app.use('/api', createHealthRouter());
  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return app;
}
