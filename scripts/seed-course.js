import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadConfig } from '../backend/src/config/env.js';
import { createSequelize } from '../backend/src/db/sequelize.js';
import { createModels } from '../backend/src/models/index.js';
import { AdminContentService } from '../backend/src/services/admin-content-service.js';
import { CourseSeedService } from '../backend/src/services/course-seed-service.js';
import { SqlExecutor } from '../backend/src/services/sql-executor.js';
import { SqlGuard } from '../backend/src/services/sql-guard.js';
import { createLogger } from '../backend/src/utils/logger.js';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const environmentPath = path.resolve(currentDirectory, '../.env');
const contentDirectory = path.resolve(currentDirectory, '../content');

export async function seedCourse({ config, models, logger, contentPath = contentDirectory }) {
  const sqlGuard = new SqlGuard({ maxSqlLength: config.limits.sqlLength });
  const sqlExecutor = new SqlExecutor({ config, logger });
  const contentService = new AdminContentService({ ...models, sqlGuard, sqlExecutor });
  const courseService = new CourseSeedService({
    contentDirectory: contentPath,
    Dataset: models.Dataset,
    contentService
  });

  try {
    return await courseService.seed();
  } finally {
    await sqlExecutor.close();
  }
}

async function runCommand() {
  process.loadEnvFile(environmentPath);
  const config = loadConfig();
  const logger = createLogger(config.nodeEnv);
  const sequelize = createSequelize(config);
  const models = createModels(sequelize);

  try {
    const result = await seedCourse({ config, models, logger });
    console.log(`Демо-курс загружен: тем — ${result.topicCount}, материалов — ${result.materialCount}, заданий — ${result.taskCount}.`);
  } finally {
    await sequelize.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCommand()
    .catch(() => {
      console.error('Не удалось загрузить демо-курс. Проверьте подготовку набора данных и содержимое content/.');
      process.exitCode = 1;
    });
}
