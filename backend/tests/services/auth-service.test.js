import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

import { AuthService } from '../../src/services/auth-service.js';

function createUser(attributes) {
  const user = { ...attributes };
  user.update = async (values) => Object.assign(user, values);
  return user;
}

describe('AuthService', () => {
  const jwtSecret = 's'.repeat(32);

  test('регистрирует пользователя с bcrypt-хешем и нормализованным email', async () => {
    let createdAttributes;
    const User = {
      create: async (attributes) => {
        createdAttributes = attributes;
        return createUser({ id: 4, role: 'student', ...attributes });
      }
    };
    const service = new AuthService({ User, jwtSecret, nodeEnv: 'test' });

    const result = await service.register({
      username: 'student_4',
      email: 'Student@Example.test',
      password: 'secure-password'
    });

    expect(result.user).toEqual({
      id: 4,
      username: 'student_4',
      email: 'student@example.test',
      role: 'student'
    });
    expect(await bcrypt.compare('secure-password', createdAttributes.passwordHash)).toBe(true);
    expect(jwt.verify(result.token, jwtSecret)).toMatchObject({ sub: 4, role: 'student' });
  });

  test('при входе обновляет last_login_at и выдаёт JWT', async () => {
    const user = createUser({
      id: 4,
      username: 'student_4',
      email: 'student@example.test',
      role: 'student',
      isBlocked: false,
      passwordHash: await bcrypt.hash('secure-password', 12)
    });
    const service = new AuthService({
      User: { findOne: async () => user },
      jwtSecret,
      nodeEnv: 'test'
    });

    const result = await service.login({ email: 'STUDENT@example.test', password: 'secure-password' });

    expect(user.lastLoginAt).toBeInstanceOf(Date);
    expect(jwt.verify(result.token, jwtSecret).sub).toBe(4);
  });

  test('не раскрывает блокировку при входе', async () => {
    const service = new AuthService({
      User: { findOne: async () => createUser({ isBlocked: true }) },
      jwtSecret,
      nodeEnv: 'test'
    });

    await expect(service.login({ email: 'student@example.test', password: 'secure-password' }))
      .rejects.toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
  });
});
