import path from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import pinoHttp from 'pino-http';

import { errorHandler, notFoundHandler } from './middleware/errors.js';
import { createExecutionRateLimiter, executionGuestKey, executionUserKey } from './middleware/rate-limit.js';
import { createAdminContentRouter } from './routes/admin-content-routes.js';
import { createAdminRouter } from './routes/admin-routes.js';
import { createAuthRouter } from './routes/auth-routes.js';
import { createContentRouter } from './routes/content-routes.js';
import { createDatasetRouter } from './routes/dataset-routes.js';
import { createHealthRouter } from './routes/health-routes.js';
import { createProgressRouter } from './routes/progress-routes.js';
import { createSandboxRouter } from './routes/sandbox-routes.js';
import { createTaskRouter } from './routes/task-routes.js';
import { createUserRouter } from './routes/user-routes.js';
import { AdminContentService } from './services/admin-content-service.js';
import { DatasetApplyService } from './services/dataset-apply-service.js';
import { DatasetService } from './services/dataset-service.js';
import { MaterialRunService } from './services/material-run-service.js';
import { ProgressService } from './services/progress-service.js';
import { ResultComparator } from './services/result-comparator.js';
import { SandboxManager } from './services/sandbox-manager.js';
import { SandboxService } from './services/sandbox-service.js';
import { SqlExecutor } from './services/sql-executor.js';
import { SqlGuard } from './services/sql-guard.js';
import { TaskCheckService } from './services/task-check-service.js';

export function createApp({ logger, sequelize, config, models, datasetService, taskCheckService, sandboxService, materialRunService, progressService, adminService, adminContentService, datasetApplyService, staticDir }) {
  const app = express();

  app.locals.sequelize = sequelize;
  app.locals.config = config;
  app.locals.models = models;
  app.use(pinoHttp({ logger }));
  app.use(express.json());
  app.use(cookieParser());
  if (config && models) {
    app.use('/api/auth', createAuthRouter({ config, models }));
    app.use('/api/admin', createAdminRouter({ config, models, adminService }));
    app.use('/api/users', createUserRouter({ config, models }));
    const userExecutionRateLimiter = createExecutionRateLimiter(executionUserKey);
    const guestExecutionRateLimiter = createExecutionRateLimiter(executionGuestKey, 20);
    const materialExecutionRateLimiter = (request, response, next) => (
      request.user ? userExecutionRateLimiter(request, response, next) : guestExecutionRateLimiter(request, response, next)
    );
    const progress = progressService ?? new ProgressService(models);
    app.use('/api', createProgressRouter({ config, models, progressService: progress }));
    if (config.database) {
      const datasets = datasetService ?? new DatasetService({ config, ...models });
      app.use('/api', createDatasetRouter({ config, models, datasetService: datasets }));
      if (config.limits) {
        const sqlGuard = new SqlGuard({ maxSqlLength: config.limits.sqlLength });
        const sqlExecutor = new SqlExecutor({ config, logger });
        const sandboxManager = new SandboxManager({ config, Sandbox: models.Sandbox });
        const sandboxes = sandboxService ?? new SandboxService({
          Dataset: models.Dataset,
          sandboxManager,
          sqlGuard,
          sqlExecutor
        });
        const materialRunner = materialRunService ?? new MaterialRunService({
          TheoryMaterial: models.TheoryMaterial,
          Dataset: models.Dataset,
          sandboxManager,
          sqlGuard,
          sqlExecutor
        });
        app.use('/api', createContentRouter({ config, models, materialRunService: materialRunner, executionRateLimiter: materialExecutionRateLimiter }));
        app.use('/api', createSandboxRouter({ config, models, sandboxService: sandboxes, executionRateLimiter: userExecutionRateLimiter }));
        const tasks = taskCheckService ?? new TaskCheckService({
          ...models,
          datasetService: datasets,
          sqlGuard,
          sqlExecutor,
          resultComparator: new ResultComparator()
        });
        app.use('/api', createTaskRouter({ config, models, taskCheckService: tasks, executionRateLimiter: userExecutionRateLimiter }));
        const adminContent = adminContentService ?? new AdminContentService({ ...models, sqlGuard, sqlExecutor });
        const datasetApplier = datasetApplyService ?? new DatasetApplyService({
          config,
          Dataset: models.Dataset,
          Task: models.Task,
          sandboxManager,
          datasetService: datasets,
          sqlExecutor
        });
        app.use('/api/admin', createAdminContentRouter({
          config,
          models,
          contentService: adminContent,
          datasetApplyService: datasetApplier
        }));
      } else {
        app.use('/api', createContentRouter({ config, models }));
      }
    } else {
      app.use('/api', createContentRouter({ config, models }));
    }
  }
  app.use('/api', createHealthRouter());
  app.use('/api', notFoundHandler);
  if (staticDir) {
    app.use(express.static(staticDir));
    app.get('/{*path}', (_request, response, next) => {
      response.sendFile(path.join(staticDir, 'index.html'), (error) => {
        if (error) next(error);
      });
    });
  }
  app.use(errorHandler);

  return app;
}
