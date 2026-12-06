import bcrypt from 'bcrypt';

import { UserService } from '../../src/services/user-service.js';

function createUser(attributes) {
  const user = { ...attributes };
  user.update = async (values) => Object.assign(user, values);
  return user;
}

describe('UserService', () => {
  test('нормализует email при обновлении профиля', async () => {
    const user = createUser({
      id: 5,
      username: 'student_5',
      email: 'student@example.test',
      role: 'student',
      createdAt: new Date('2026-01-01'),
      lastLoginAt: null
    });
    const service = new UserService({ User: { findByPk: async () => user } });

    const result = await service.updateProfile(5, { email: 'NEW@Example.test' });

    expect(user.email).toBe('new@example.test');
    expect(result.email).toBe('new@example.test');
  });

  test('не изменяет пароль без подтверждения текущего', async () => {
    const oldHash = await bcrypt.hash('current-password', 12);
    const user = createUser({ id: 5, passwordHash: oldHash });
    const service = new UserService({ User: { findByPk: async () => user } });

    await expect(service.changePassword(5, {
      currentPassword: 'wrong-password',
      password: 'new-password'
    })).rejects.toMatchObject({ status: 400, code: 'INVALID_CURRENT_PASSWORD' });

    expect(user.passwordHash).toBe(oldHash);
  });

  test('хеширует новый пароль после подтверждения текущего', async () => {
    const user = createUser({ id: 5, passwordHash: await bcrypt.hash('current-password', 12) });
    const service = new UserService({ User: { findByPk: async () => user } });

    await service.changePassword(5, { currentPassword: 'current-password', password: 'new-password' });

    expect(await bcrypt.compare('new-password', user.passwordHash)).toBe(true);
  });
});
