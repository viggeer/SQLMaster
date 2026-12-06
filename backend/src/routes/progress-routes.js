import { Router } from 'express';

import { createProgressController } from '../controllers/progress-controller.js';
import { authenticate } from '../middleware/auth.js';

export function createProgressRouter({ config, models, progressService }) {
  const router = Router();
  const controller = createProgressController(progressService);
  const authenticated = authenticate({ User: models.User, jwtSecret: config.jwtSecret });

  router.get('/progress', authenticated, controller.summary);
  router.get('/submissions', authenticated, controller.history);
  router.get('/submissions/:id', authenticated, controller.submission);

  return router;
}
