import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcrypt';

import { loadConfig } from '../backend/src/config/env.js';
import { createSequelize } from '../backend/src/db/sequelize.js';
import { createModels } from '../backend/src/models/index.js';

const saltRounds = 12;
const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const environmentPath = path.resolve(currentDirectory, '../.env');

export async function hashAdminPassword(password) {
  return bcrypt.hash(password, saltRounds);
}

export async function seedAdmin(User, admin, hashPassword = hashAdminPassword) {
  const passwordHash = await hashPassword(admin.password);
  const userWithEmail = await User.findOne({ where: { email: admin.email } });

  if (userWithEmail) {
    await userWithEmail.update({
      passwordHash,
      role: 'admin',
      isBlocked: false
    });
    return;
  }

  await User.upsert({
    username: admin.username,
    email: admin.email,
    passwordHash,
    role: 'admin',
    isBlocked: false
  });
}

async function runCommand() {
  process.loadEnvFile(environmentPath);
  const config = loadConfig();
  const sequelize = createSequelize(config);
  const { User } = createModels(sequelize);

  try {
    await seedAdmin(User, config.admin);
    console.log('Учётная запись администратора подготовлена.');
  } finally {
    await sequelize.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCommand()
    .catch(() => {
      console.error('Не удалось подготовить учётную запись администратора. Проверьте параметры подключения.');
      process.exitCode = 1;
    });
}
