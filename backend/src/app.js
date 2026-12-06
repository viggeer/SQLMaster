import cookieParser from 'cookie-parser';
import express from 'express';
import pinoHttp from 'pino-http';

import { errorHandler, notFoundHandler } from './middleware/errors.js';
import { createAuthRouter } from './routes/auth-routes.js';
import { createContentRouter } from './routes/content-routes.js';
import { createDatasetRouter } from './routes/dataset-routes.js';
import { createHealthRouter } from './routes/health-routes.js';
import { createTaskRouter } from './routes/task-routes.js';
import { createUserRouter } from './routes/user-routes.js';
import { DatasetService } from './services/dataset-service.js';
import { ResultComparator } from './services/result-comparator.js';
import { SqlExecutor } from './services/sql-executor.js';
import { SqlGuard } from './services/sql-guard.js';
import { TaskCheckService } from './services/task-check-service.js';

export function createApp({ logger, sequelize, config, models, datasetService, taskCheckService }) {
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
    if (config.database) {
      const datasets = datasetService ?? new DatasetService({ config, ...models });
      app.use('/api', createDatasetRouter({ config, models, datasetService: datasets }));
      if (config.limits) {
        const tasks = taskCheckService ?? new TaskCheckService({
          ...models,
          datasetService: datasets,
          sqlGuard: new SqlGuard({ maxSqlLength: config.limits.sqlLength }),
          sqlExecutor: new SqlExecutor({ config, logger }),
          resultComparator: new ResultComparator()
        });
        app.use('/api', createTaskRouter({ config, models, taskCheckService: tasks }));
      }
    }
  }
  app.use('/api', createHealthRouter());
  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return app;
}
