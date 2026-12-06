import { createSequelize } from '../../src/db/sequelize.js';
import { createModels } from '../../src/models/index.js';
import { config } from '../integration/mysql-test-utils.js';

describe('T7: Sequelize-модели', () => {
  let sequelize;

  beforeAll(() => {
    sequelize = createSequelize(config);
  });

  afterAll(async () => {
    await sequelize?.close();
  });

  test('поля моделей совпадают с фактическими таблицами', async () => {
    const models = createModels(sequelize);

    for (const model of Object.values(models)) {
      const [columns] = await sequelize.query(
        `SELECT COLUMN_NAME FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = 'sqlmaster' AND TABLE_NAME = ?
         ORDER BY ORDINAL_POSITION`,
        { replacements: [model.getTableName()] }
      );
      const modelColumns = Object.values(model.getAttributes())
        .map((attribute) => attribute.field)
        .sort();
      const databaseColumns = columns.map(({ COLUMN_NAME: name }) => name).sort();

      expect(modelColumns).toEqual(databaseColumns);
    }
  });
});
