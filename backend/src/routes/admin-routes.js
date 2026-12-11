import { Router } from 'express';

import { createAdminController } from '../controllers/admin-controller.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateBody, z } from '../middleware/validate.js';
import { AdminService } from '../services/admin-service.js';

export function createAdminRouter({ config, models, adminService }) {
  const router = Router();
  const controller = createAdminController(adminService ?? new AdminService(models));
  const authenticatedAdmin = [
    authenticate({ User: models.User, jwtSecret: config.jwtSecret }),
    requireRole('admin')
  ];

  router.get('/users', ...authenticatedAdmin, controller.listUsers);
  router.patch('/users/:id/block', ...authenticatedAdmin, validateBody(z.object({ isBlocked: z.boolean() })), controller.setBlocked);
  router.get('/stats', ...authenticatedAdmin, controller.stats);

  return router;
}
