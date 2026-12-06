import { Router } from 'express';

import { createSandboxController } from '../controllers/sandbox-controller.js';
import { authenticate } from '../middleware/auth.js';
import { validateBody, z } from '../middleware/validate.js';

const submission = z.object({ sql: z.string().trim().min(1).max(5000) });

export function createSandboxRouter({ config, models, sandboxService, executionRateLimiter }) {
  const router = Router();
  const controller = createSandboxController(sandboxService);
  const authenticated = authenticate({ User: models.User, jwtSecret: config.jwtSecret });

  router.get('/sandbox/datasets', authenticated, controller.list);
  router.post('/sandbox/:datasetId/run', authenticated, executionRateLimiter, validateBody(submission), controller.run);
  router.post('/sandbox/:datasetId/reset', authenticated, controller.reset);

  return router;
}
