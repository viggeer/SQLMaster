import { Router } from 'express';

import { createDatasetController } from '../controllers/dataset-controller.js';
import { optionalAuthenticate } from '../middleware/auth.js';

export function createDatasetRouter({ config, models, datasetService }) {
  const router = Router();
  const controller = createDatasetController(datasetService);
  const optional = optionalAuthenticate({ User: models.User, jwtSecret: config.jwtSecret });

  router.get('/datasets/:id/schema', optional, controller.schema);

  return router;
}
