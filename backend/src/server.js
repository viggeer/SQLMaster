import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { createSequelize } from './db/sequelize.js';
import { createModels } from './models/index.js';
import { createLogger } from './utils/logger.js';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));

process.loadEnvFile(path.resolve(currentDirectory, '../../.env'));
const config = loadConfig();
const logger = createLogger(config.nodeEnv);
const sequelize = createSequelize(config);

const models = createModels(sequelize);

const app = createApp({ logger, sequelize, config, models });
app.listen(config.port, '127.0.0.1', () => {
  logger.info({ host: '127.0.0.1', port: config.port }, 'Сервер запущен.');
});
