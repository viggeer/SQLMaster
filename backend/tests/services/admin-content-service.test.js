import { AdminContentService } from '../../src/services/admin-content-service.js';

function model(records) {
  return {
    findByPk: async (id) => records.find((item) => item.id === id) ?? null,
    findAll: async () => records,
    count: async () => 0,
    create: async (attributes) => {
      const item = { id: records.length + 1, ...attributes, update: async (values) => Object.assign(item, values), destroy: async () => records.splice(records.indexOf(item), 1) };
      records.push(item);
      return item;
    }
  };
}

function createService() {
  const topics = [{ id: 1, title: 'Основы', update: async () => {}, destroy: async () => {} }];
  const datasets = [{ id: 1, code: 'shop', title: 'Магазин', update: async () => {}, destroy: async () => {} }];
  const tasks = [];
  const hints = { destroy: async () => {}, bulkCreate: async () => {}, findAll: async () => [] };
  return new AdminContentService({
    Topic: model(topics),
    Dataset: model(datasets),
    TheoryMaterial: { ...model([]), count: async () => 0 },
    Task: { ...model(tasks), count: async () => 0 },
    TaskHint: hints,
    Submission: { count: async () => 0 },
    sqlGuard: { validate: (sql) => { if (sql === 'DELETE FROM products') throw new Error('forbidden'); } },
    sqlExecutor: { run: async () => ({ columns: [{ name: 'id' }], rows: [[1]], rowCount: 1, truncated: false }) }
  });
}

const taskAttributes = {
  topicId: 1,
  datasetId: 1,
  title: 'Список товаров',
  description: 'Выведите идентификаторы товаров.',
  difficulty: 'beginner',
  referenceQuery: 'SELECT id FROM products',
  isOrderSignificant: true,
  orderIndex: 1,
  isPublished: true,
  hints: [{ step: 1, content: 'Начните с таблицы товаров.' }]
};

describe('AdminContentService', () => {
  test('проверяет эталонный запрос и сохраняет задание с подсказками', async () => {
    const service = createService();

    await expect(service.createTask(taskAttributes)).resolves.toMatchObject({
      id: 1,
      hints: taskAttributes.hints,
      expectedResult: { rowCount: 1 }
    });
  });

  test('отклоняет эталон без результата и некорректные подсказки', async () => {
    const service = createService();

    await expect(service.createTask({ ...taskAttributes, hints: [] })).rejects.toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
    await expect(service.createTask({ ...taskAttributes, hints: [{ step: 1, content: 'Первая' }, { step: 1, content: 'Повтор' }] }))
      .rejects.toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
    await expect(service.createTask({ ...taskAttributes, referenceQuery: 'DELETE FROM products' }))
      .rejects.toThrow('forbidden');
  });

  test('не удаляет набор с зависимостями и проверяет init-скрипт', async () => {
    const service = createService();
    service.Task.count = async () => 1;

    await expect(service.deleteDataset(1)).rejects.toMatchObject({ status: 409, code: 'DEPENDENCY_EXISTS' });
    await expect(service.createDataset({ code: 'sample', title: 'Пример', description: 'Описание', initScript: 'DROP TABLE products;' }))
      .rejects.toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
  });
});
