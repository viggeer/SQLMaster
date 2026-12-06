import { Router } from 'express';

import { createContentController } from '../controllers/content-controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.js';
import { validateBody, z } from '../middleware/validate.js';
import { ContentService } from '../services/content-service.js';

const submission = z.object({ sql: z.string().trim().min(1).max(5000) });

export function createContentRouter({ config, models, materialRunService, executionRateLimiter }) {
  const router = Router();
  const contentService = new ContentService(models);
  const controller = createContentController({
    listTopics: contentService.listTopics.bind(contentService),
    topic: contentService.topic.bind(contentService),
    demoMaterials: contentService.demoMaterials.bind(contentService),
    material: contentService.material.bind(contentService),
    search: contentService.search.bind(contentService),
    run: materialRunService?.run.bind(materialRunService)
  });
  const authenticated = authenticate({ User: models.User, jwtSecret: config.jwtSecret });
  const optional = optionalAuthenticate({ User: models.User, jwtSecret: config.jwtSecret });

  router.get('/topics', authenticated, controller.listTopics);
  router.get('/topics/:id', authenticated, controller.topic);
  router.get('/materials/demo', controller.demoMaterials);
  router.get('/materials/search', optional, controller.search);
  router.get('/materials/:id', optional, controller.material);
  if (materialRunService) {
    router.post('/materials/:id/run', optional, executionRateLimiter, validateBody(submission), controller.run);
  }

  return router;
}
