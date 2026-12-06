import { ProgressService } from '../../src/services/progress-service.js';

function createService() {
  const submissions = [
    { id: 1, userId: 4, taskId: 1, code: 'SELECT 1', status: 'correct', feedback: 'Верно!', executionTimeMs: 10, submittedAt: '2026-01-03' },
    { id: 2, userId: 4, taskId: 2, code: 'SELECT 2', status: 'incorrect', feedback: 'Неверно.', executionTimeMs: 12, submittedAt: '2026-01-02' },
    { id: 3, userId: 4, taskId: 9, code: 'SELECT old', status: 'correct', feedback: 'Верно!', executionTimeMs: 8, submittedAt: '2026-01-01' }
  ];
  const tasks = [
    { id: 1, topicId: 1, title: 'Выборка', difficulty: 'beginner', isPublished: true },
    { id: 2, topicId: 1, title: 'Фильтр', difficulty: 'intermediate', isPublished: true },
    { id: 3, topicId: 2, title: 'Агрегаты', difficulty: 'advanced', isPublished: true }
  ];
  return new ProgressService({
    Topic: { findAll: async () => [{ id: 1, title: 'Основы' }, { id: 2, title: 'Агрегаты' }, { id: 3, title: 'Пустая' }] },
    Task: {
      findAll: async ({ where } = {}) => where?.id ? tasks.filter((task) => where.id.includes(task.id)) : tasks,
      findByPk: async (id) => tasks.find((task) => task.id === id) ?? null
    },
    Submission: {
      findAll: async ({ where }) => submissions.filter((submission) => submission.userId === where.userId),
      findAndCountAll: async ({ where }) => {
        const rows = submissions.filter((submission) => submission.userId === where.userId && (!where.taskId || submission.taskId === where.taskId));
        return { rows, count: rows.length };
      },
      findOne: async ({ where }) => submissions.find((submission) => submission.id === where.id && submission.userId === where.userId) ?? null
    }
  });
}

describe('ProgressService', () => {
  test('считает только опубликованные задания и исключает пустые темы', async () => {
    const service = createService();

    await expect(service.summary(4)).resolves.toEqual({
      overall: { solved: 1, total: 3, percent: 33, attempts: 3 },
      topics: [
        { id: 1, title: 'Основы', solved: 1, total: 2, percent: 50 },
        { id: 2, title: 'Агрегаты', solved: 0, total: 1, percent: 0 }
      ],
      difficulties: [
        { difficulty: 'beginner', solved: 1, total: 1, percent: 100 },
        { difficulty: 'intermediate', solved: 0, total: 1, percent: 0 },
        { difficulty: 'advanced', solved: 0, total: 1, percent: 0 }
      ]
    });
  });

  test('возвращает историю без кода и отдельную попытку только владельцу', async () => {
    const service = createService();

    await expect(service.history(4, { taskId: '1', page: '1' })).resolves.toMatchObject({
      page: 1,
      total: 1,
      totalPages: 1,
      submissions: [expect.not.objectContaining({ code: expect.anything() })]
    });
    await expect(service.submission(1, 4)).resolves.toMatchObject({ code: 'SELECT 1', task: { title: 'Выборка' } });
    await expect(service.submission(1, 5)).rejects.toMatchObject({ status: 404, code: 'SUBMISSION_NOT_FOUND' });
  });

  test('отклоняет некорректную страницу истории', async () => {
    const service = createService();

    await expect(service.history(4, { page: '0' })).rejects.toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
  });
});
