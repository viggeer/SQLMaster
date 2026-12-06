import { jest } from '@jest/globals';
import jwt from 'jsonwebtoken';

import { authenticate, requireRole } from '../../src/middleware/auth.js';
import { ApiError, errorHandler } from '../../src/middleware/errors.js';
import { validateBody, z } from '../../src/middleware/validate.js';

async function invoke(middleware, request = {}) {
  return new Promise((resolve) => {
    middleware(request, {}, (error) => resolve({ error, request }));
  });
}

describe('middleware authentication', () => {
  const jwtSecret = 'a'.repeat(32);

  test('загружает актуальную роль пользователя из БД', async () => {
    const token = jwt.sign({ sub: 7, role: 'student' }, jwtSecret);
    const { error, request } = await invoke(authenticate({
      jwtSecret,
      User: { findByPk: async () => ({ id: 7, role: 'admin', isBlocked: false }) }
    }), { cookies: { token } });

    expect(error).toBeUndefined();
    expect(request.user).toEqual({ id: 7, role: 'admin' });
  });

  test('отклоняет заблокированного пользователя с действительным JWT', async () => {
    const token = jwt.sign({ sub: 7 }, jwtSecret);
    const { error } = await invoke(authenticate({
      jwtSecret,
      User: { findByPk: async () => ({ id: 7, role: 'student', isBlocked: true }) }
    }), { cookies: { token } });

    expect(error).toMatchObject({ status: 403, code: 'USER_BLOCKED' });
  });

  test('отклоняет JWT с нечисловым идентификатором', async () => {
    const token = jwt.sign({ sub: '7' }, jwtSecret);
    const { error } = await invoke(authenticate({
      jwtSecret,
      User: { findByPk: async () => ({ id: 7, role: 'student', isBlocked: false }) }
    }), { cookies: { token } });

    expect(error).toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
  });

  test('requireRole запрещает доступ студенту к маршруту администратора', async () => {
    const { error } = await invoke(requireRole('admin'), { user: { id: 7, role: 'student' } });

    expect(error).toMatchObject({ status: 403, code: 'FORBIDDEN' });
  });
});

describe('middleware validation and errors', () => {
  test('передаёт контроллеру только проверенное тело запроса', async () => {
    const { error, request } = await invoke(validateBody(z.object({ email: z.string().email() })), {
      body: { email: 'student@example.test', ignored: 'value' }
    });

    expect(error).toBeUndefined();
    expect(request.validatedBody).toEqual({ email: 'student@example.test' });
  });

  test('возвращает единый формат ожидаемой ошибки', () => {
    const response = {
      headersSent: false,
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };

    errorHandler(new ApiError(400, 'VALIDATION_ERROR', 'Некорректные данные запроса.'), {}, response, jest.fn());

    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.json).toHaveBeenCalledWith({
      error: { code: 'VALIDATION_ERROR', message: 'Некорректные данные запроса.' }
    });
  });
});
