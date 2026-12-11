import { ApiError } from '../../src/middleware/errors.js';
import { TaskCheckService } from '../../src/services/task-check-service.js';

function task(attributes) {
  return { ...attributes };
}

function createService() {
  const submissions = [];
  const hintQueries = [];
  const executor = { run: async (sql) => ({ columns: [{ name: 'id', type: 'INT' }], rows: sql === 'SELECT wrong' ? [[2]] : [[1]], truncated: false, executionTimeMs: 12 }) };
  const service = new TaskCheckService({
    Task: {
      findAll: async () => [task({ id: 1, topicId: 1, datasetId: 1, title: 'Товары', difficulty: 'beginner', orderIndex: 1 })],
      findOne: async ({ where }) => where.id === 1 ? task({ id: 1, topicId: 1, datasetId: 1, title: 'Товары', description: 'Выберите товар.', difficulty: 'beginner', orderIndex: 1, isOrderSignificant: false, referenceQuery: 'SELECT id' }) : null
    },
    Dataset: { findByPk: async () => ({ id: 1, code: 'shop' }) },
    TaskHint: {
      findAll: async (query) => {
        hintQueries.push(query);
        return query.where.taskId === 1 ? [
          { step: 1, content: 'Начните с таблицы products.' },
          { step: 2, content: 'Добавьте сортировку.' }
        ] : [];
      }
    },
    Submission: {
      findAll: async () => submissions.filter((item) => item.status === 'correct'),
      create: async (attributes) => submissions.push(attributes)
    },
    sqlGuard: { validate: (sql) => { if (sql === 'SELECT forbidden') { throw new ApiError(400, 'SQL_NOT_ALLOWED', 'Запрос запрещён.'); } } },
    sqlExecutor: executor,
    resultComparator: { compare: (actual, expected) => actual.rows[0][0] === expected.rows[0][0] ? { status: 'correct', feedback: 'Верно!' } : { status: 'incorrect', feedback: 'Данные не совпадают.' } },
    datasetService: { schemaOf: async () => ({ tables: [] }) }
  });
  return { service, submissions, hintQueries };
}

describe('TaskCheckService', () => {
  test('отмечает решённые задания и применяет фильтр статуса', async () => {
    const { service, submissions } = createService();
    submissions.push({ taskId: 1, userId: 4, status: 'correct' });

    await expect(service.list(4, { status: 'solved' })).resolves.toEqual([expect.objectContaining({ id: 1, solved: true })]);
    await expect(service.list(4, { status: 'unsolved' })).resolves.toEqual([]);
  });

  test('возвращает подсказки задания по шагам', async () => {
    const { service, hintQueries } = createService();

    await expect(service.task(1, { id: 4 })).resolves.toEqual(expect.objectContaining({
      hints: [
        { step: 1, content: 'Начните с таблицы products.' },
        { step: 2, content: 'Добавьте сортировку.' }
      ]
    }));
    expect(hintQueries).toEqual([expect.objectContaining({
      where: { taskId: 1 },
      attributes: ['step', 'content'],
      order: [['step', 'ASC']]
    })]);
  });

  test('выполняет и сохраняет корректную проверку', async () => {
    const { service, submissions } = createService();
    const response = await service.submit(1, 4, 'SELECT id');

    expect(response).toMatchObject({ status: 'correct', feedback: 'Верно!' });
    expect(submissions).toEqual([expect.objectContaining({ userId: 4, taskId: 1, status: 'correct', executionTimeMs: 12 })]);
  });

  test('сохраняет ошибку фильтра как попытку', async () => {
    const { service, submissions } = createService();
    await expect(service.submit(1, 4, 'SELECT forbidden')).resolves.toEqual({ status: 'error', feedback: 'Запрос запрещён.' });
    expect(submissions).toEqual([expect.objectContaining({ status: 'error', code: 'SELECT forbidden' })]);
  });

  test('не возвращает скрытое или отсутствующее задание', async () => {
    const { service } = createService();
    await expect(service.run(2, 'SELECT id')).rejects.toMatchObject({ status: 404, code: 'TASK_NOT_FOUND' });
  });
});
