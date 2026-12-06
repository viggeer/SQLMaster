import bcrypt from 'bcrypt';

import { createSequelize } from '../../src/db/sequelize.js';
import { createModels } from '../../src/models/index.js';
import { seedAdmin } from '../../../scripts/seed-admin.js';
import { config } from './mysql-test-utils.js';

describe('T8: фактический seed:admin', () => {
  let sequelize;
  let User;

  beforeAll(() => {
    sequelize = createSequelize(config);
    ({ User } = createModels(sequelize));
  });

  afterAll(async () => {
    await sequelize?.close();
  });

  test('создаёт администратора без дубликата и с bcrypt-хешем', async () => {
    await seedAdmin(User, config.admin);
    await seedAdmin(User, config.admin);

    const users = await User.findAll({
      where: { email: config.admin.email },
      attributes: ['passwordHash', 'role', 'isBlocked']
    });

    expect(users).toHaveLength(1);
    expect(users[0].role).toBe('admin');
    expect(users[0].isBlocked).toBe(false);
    await expect(bcrypt.compare(config.admin.password, users[0].passwordHash)).resolves.toBe(true);
  });
});
