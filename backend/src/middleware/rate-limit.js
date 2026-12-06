import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

import { ApiError } from './errors.js';

function limitHandler(request, response, next) {
  next(new ApiError(429, 'RATE_LIMITED', 'Слишком много запросов. Попробуйте позже.'));
}

export function createLoginRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: limitHandler
  });
}

export function executionUserKey(request) {
  return `user:${request.user.id}`;
}

export function executionGuestKey(request) {
  return `ip:${ipKeyGenerator(request.ip)}`;
}

export function createExecutionRateLimiter(keyGenerator, limit = 30) {
  return rateLimit({
    windowMs: 60 * 1000,
    limit,
    keyGenerator,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: limitHandler
  });
}
