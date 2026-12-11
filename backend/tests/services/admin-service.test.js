import { Op } from 'sequelize';

import { AdminService } from '../../src/services/admin-service.js';

function createService() {
  const users = [
    { id: 1, username: 'admin', email: 'admin@example.test', role: 'admin', isBlocked: false, createdAt: '2026-01-10', lastLoginAt: '2026-01-10', update: async (values) => Object.assign(users[0], values) },
    { id: 2, username: 'student', email: 'student@example.test', role: 'student', isBlocked: false, createdAt: '2026-01-05', lastLoginAt: null, update: async (values) => Object.assign(users[1], values) }
  ];
  const submissions = [
    { userId: 2, taskId: 1, status: 'incorrect', submittedAt: '2026-01-09' },
    { userId: 2, taskId: 1, status: 'correct', submittedAt: '2026-01-10' },
    { userId: 2, taskId: 2, status: 'error', submittedAt: '2026-01-01' }
  ];
  const service = new AdminService({
    User: {
      findAndCountAll: async ({ where }) => {
        const query = where?.[Op.or]?.[0]?.username?.[Op.like]?.slice(1, -1);
        const rows = query ? users.filter((user) => user.username.includes(query) || user.email.includes(query)) : users;
        return { rows, count: rows.length };
      },
      findByPk: async (id) => users.find((user) => user.id === id) ?? null,
      count: async ({ where } = {}) => where ? 1 : users.length
    },
    Submission: {
      findAll: async ({ where } = {}) => {
        if (where?.userId) {
          return submissions.filter((submission) => where.userId.includes(submission.userId) && submission.status === where.status);
        }
        return submissions;
      },
      count: async ({ where } = {}) => {
        if (!where) return submissions.length;
        if (where.status) return submissions.filter((submission) => submission.status === where.status).length;
        if (where.submittedAt) return 2;
        return 0;
      }
    },
    Task: {
      findAll: async () => [{ id: 1, title: 'Фильтр' }, { id: 2, title: 'Группировка' }]
    },
    now: () => new Date('2026-01-11T00:00:00.000Z')
  });
  return { service, users };
}

describe('AdminService', () => {
  test('возвращает страницу пользователей с числом уникальных решённых заданий', async () => {
    const { service } = createService();

    await expect(service.listUsers({ q: 'student', page: '1' })).resolves.toEqual({
      users: [{
        id: 2,
        username: 'student',
        email: 'student@example.test',
        role: 'student',
        isBlocked: false,
        createdAt: '2026-01-05',
        lastLoginAt: null,
        solvedTasks: 1
      }],
      page: 1,
      total: 1,
      totalPages: 1
    });
  });

  test('не разрешает блокировать себя и других администраторов', async () => {
    const { service, users } = createService();

    await expect(service.setBlocked(1, true, 1)).rejects.toMatchObject({ status: 409, code: 'BLOCKING_FORBIDDEN' });
    await expect(service.setBlocked(1, true, 2)).rejects.toMatchObject({ status: 409, code: 'BLOCKING_FORBIDDEN' });
    await expect(service.setBlocked(2, true, 1)).resolves.toMatchObject({ id: 2, isBlocked: true });
    expect(users[1].isBlocked).toBe(true);
  });

  test('считает статистику и ранжирует задания по доле верных попыток', async () => {
    const { service } = createService();

    await expect(service.stats()).resolves.toEqual({
      users: { total: 2, newLast7Days: 1, activeLast7Days: 1 },
      submissions: { total: 3, last7Days: 2, correctRate: 33 },
      hardestTasks: [
        { id: 2, title: 'Группировка', attempts: 1, correct: 0, incorrect: 0, error: 1, successRate: 0 },
        { id: 1, title: 'Фильтр', attempts: 2, correct: 1, incorrect: 1, error: 0, successRate: 50 }
      ]
    });
  });

  test('отклоняет некорректные параметры списка', async () => {
    const { service } = createService();

    await expect(service.listUsers({ page: '0' })).rejects.toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
  });
});
