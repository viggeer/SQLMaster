import { Sequelize } from 'sequelize';

const localDatabaseHosts = new Set(['localhost', '127.0.0.1', '::1']);

export function createSequelize(config) {
  return new Sequelize('sqlmaster', 'sqlm_app', config.database.appPassword, {
    host: config.database.host,
    port: config.database.port,
    dialect: 'mysql',
    logging: false,
    dialectOptions: {
      allowPublicKeyRetrieval: localDatabaseHosts.has(config.database.host)
    }
  });
}
