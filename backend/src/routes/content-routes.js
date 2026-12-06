import { Router } from 'express';

import { createContentController } from '../controllers/content-controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.js';
import { ContentService } from '../services/content-service.js';

export function createContentRouter({ config, models }) {
  const router = Router();
  const controller = createContentController(new ContentService(models));
  const authenticated = authenticate({ User: models.User, jwtSecret: config.jwtSecret });
  const optional = optionalAuthenticate({ User: models.User, jwtSecret: config.jwtSecret });

  router.get('/topics', authenticated, controller.listTopics);
  router.get('/topics/:id', authenticated, controller.topic);
  router.get('/materials/demo', controller.demoMaterials);
  router.get('/materials/search', optional, controller.search);
  router.get('/materials/:id', optional, controller.material);

  return router;
}
