import jwt from 'jsonwebtoken';

import { ApiError } from './errors.js';

function authenticationError() {
  return new ApiError(401, 'UNAUTHENTICATED', 'Требуется войти в систему.');
}

export function authenticate({ User, jwtSecret }) {
  return async (request, response, next) => {
    const token = request.cookies?.token;

    if (!token) {
      next(authenticationError());
      return;
    }

    let payload;
    try {
      payload = jwt.verify(token, jwtSecret);
    } catch {
      next(authenticationError());
      return;
    }

    if (!Number.isInteger(payload.sub)) {
      next(authenticationError());
      return;
    }

    try {
      const user = await User.findByPk(payload.sub);
      if (!user) {
        next(authenticationError());
        return;
      }
      if (user.isBlocked) {
        next(new ApiError(403, 'USER_BLOCKED', 'Учётная запись заблокирована.'));
        return;
      }

      request.user = {
        id: user.id,
        role: user.role
      };
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function optionalAuthenticate(options) {
  const requiredAuthentication = authenticate(options);

  return (request, response, next) => {
    if (!request.cookies?.token) {
      next();
      return;
    }
    requiredAuthentication(request, response, next);
  };
}

export function requireRole(...roles) {
  return (request, response, next) => {
    if (!request.user || !roles.includes(request.user.role)) {
      next(new ApiError(403, 'FORBIDDEN', 'Недостаточно прав для выполнения операции.'));
      return;
    }

    next();
  };
}
