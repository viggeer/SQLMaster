import bcrypt from 'bcrypt';

import { hashAdminPassword, seedAdmin } from '../../../scripts/seed-admin.js';

describe('seed:admin', () => {
  const admin = {
    username: 'admin',
    email: 'admin@example.local',
    password: 'correct horse battery staple'
  };

  test('создаёт администратора с bcrypt-хешем пароля', async () => {
    const passwordHash = await hashAdminPassword(admin.password);

    expect(passwordHash).not.toBe(admin.password);
    await expect(bcrypt.compare(admin.password, passwordHash)).resolves.toBe(true);
  });

  test('идемпотентно обновляет администратора без дублирования', async () => {
    const calls = [];
    const User = { upsert: async (values) => calls.push(values) };
    const hashPassword = async () => '$2b$12$hashed-password';

    await seedAdmin(User, admin, hashPassword);
    await seedAdmin(User, admin, hashPassword);

    expect(calls).toHaveLength(2);
    expect(calls.at(-1)).toEqual({
      username: admin.username,
      email: admin.email,
      passwordHash: '$2b$12$hashed-password',
      role: 'admin',
      isBlocked: false
    });
  });
});
