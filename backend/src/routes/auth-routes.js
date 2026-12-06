import { Router } from 'express';

import { createAuthController } from '../controllers/auth-controller.js';
import { authenticate } from '../middleware/auth.js';
import { createLoginRateLimiter } from '../middleware/rate-limit.js';
import { validateBody, z } from '../middleware/validate.js';
import { AuthService } from '../services/auth-service.js';

const username = z.string().regex(/^[A-Za-z0-9_]{3,30}$/);
const email = z.string().trim().email().max(100);
const password = z.string().min(8).max(72);

export function createAuthRouter({ config, models }) {
  const router = Router();
  const authService = new AuthService({
    User: models.User,
    jwtSecret: config.jwtSecret,
    nodeEnv: config.nodeEnv
  });
  const controller = createAuthController(authService);

  router.post('/register', validateBody(z.object({ username, email, password })), controller.register);
  router.post('/login', createLoginRateLimiter(), validateBody(z.object({ email, password })), controller.login);
  router.post('/logout', authenticate({ User: models.User, jwtSecret: config.jwtSecret }), controller.logout);

  return router;
}
