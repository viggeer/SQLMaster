import { Router } from 'express';

import { createTaskController } from '../controllers/task-controller.js';
import { authenticate } from '../middleware/auth.js';
import { validateBody, z } from '../middleware/validate.js';

const submission = z.object({ sql: z.string().trim().min(1).max(5000) });

export function createTaskRouter({ config, models, taskCheckService, executionRateLimiter }) {
  const router = Router();
  const controller = createTaskController(taskCheckService);
  const authenticated = authenticate({ User: models.User, jwtSecret: config.jwtSecret });

  router.get('/tasks', authenticated, controller.list);
  router.get('/tasks/:id', authenticated, controller.task);
  router.post('/tasks/:id/run', authenticated, executionRateLimiter, validateBody(submission), controller.run);
  router.post('/tasks/:id/submit', authenticated, executionRateLimiter, validateBody(submission), controller.submit);

  return router;
}
