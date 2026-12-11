import { Router } from 'express';

import { createAdminContentController } from '../controllers/admin-content-controller.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateBody, z } from '../middleware/validate.js';
import { AdminContentService } from '../services/admin-content-service.js';

const identifier = z.number().int().positive();
const orderIndex = z.number().int().min(0);
const text = (max) => z.string().trim().min(1).max(max);
const publication = z.boolean();
const topic = z.object({ title: text(100), description: text(65535), orderIndex, isPublished: publication });
const material = z.object({
  topicId: identifier,
  datasetId: identifier.nullable(),
  title: text(200),
  content: text(65535),
  orderIndex,
  isDemo: z.boolean(),
  isPublished: publication
});
const task = z.object({
  topicId: identifier,
  datasetId: identifier,
  title: text(200),
  description: text(65535),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced']),
  referenceQuery: z.string().trim().min(1).max(5000),
  isOrderSignificant: z.boolean(),
  orderIndex,
  isPublished: publication,
  hints: z.array(z.object({ step: z.number().int(), content: text(65535) })).min(1).max(3)
});
const dataset = z.object({
  code: z.string().regex(/^[a-z][a-z0-9_]{1,29}$/),
  title: text(100),
  description: text(65535),
  initScript: z.string().min(1).max(1024 * 1024)
});

export function createAdminContentRouter({ config, models, contentService, datasetApplyService }) {
  const router = Router();
  const controller = createAdminContentController(contentService ?? new AdminContentService(models), datasetApplyService);
  const admin = [authenticate({ User: models.User, jwtSecret: config.jwtSecret }), requireRole('admin')];

  router.get('/topics', ...admin, controller.listTopics);
  router.post('/topics', ...admin, validateBody(topic), controller.createTopic);
  router.put('/topics/:id', ...admin, validateBody(topic), controller.updateTopic);
  router.delete('/topics/:id', ...admin, controller.deleteTopic);

  router.get('/materials', ...admin, controller.listMaterials);
  router.post('/materials', ...admin, validateBody(material), controller.createMaterial);
  router.put('/materials/:id', ...admin, validateBody(material), controller.updateMaterial);
  router.delete('/materials/:id', ...admin, controller.deleteMaterial);

  router.get('/tasks', ...admin, controller.listTasks);
  router.post('/tasks', ...admin, validateBody(task), controller.createTask);
  router.put('/tasks/:id', ...admin, validateBody(task), controller.updateTask);
  router.delete('/tasks/:id', ...admin, controller.deleteTask);

  router.get('/datasets', ...admin, controller.listDatasets);
  router.post('/datasets', ...admin, validateBody(dataset), controller.createDataset);
  router.put('/datasets/:id', ...admin, validateBody(dataset), controller.updateDataset);
  router.delete('/datasets/:id', ...admin, controller.deleteDataset);
  router.post('/datasets/:id/apply', ...admin, controller.applyDataset);

  return router;
}
