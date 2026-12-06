import { Router } from 'express';

import { createUserController } from '../controllers/user-controller.js';
import { authenticate } from '../middleware/auth.js';
import { validateBody, z } from '../middleware/validate.js';
import { UserService } from '../services/user-service.js';

const username = z.string().regex(/^[A-Za-z0-9_]{3,30}$/);
const email = z.string().trim().email().max(100);
const password = z.string().min(8).max(72);

export function createUserRouter({ config, models }) {
  const router = Router();
  const controller = createUserController(new UserService({ User: models.User }));
  const authenticated = authenticate({ User: models.User, jwtSecret: config.jwtSecret });

  router.get('/me', authenticated, controller.profile);
  router.patch('/me', authenticated, validateBody(z.object({ username: username.optional(), email: email.optional() })
    .refine((body) => Object.keys(body).length > 0)), controller.updateProfile);
  router.put('/me/password', authenticated, validateBody(z.object({ currentPassword: password, password })), controller.changePassword);

  return router;
}
