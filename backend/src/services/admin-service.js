import { Op } from 'sequelize';

import { ApiError } from '../middleware/errors.js';

const pageSize = 20;
const hardestTasksLimit = 5;

function invalidFilter() {
  return new ApiError(400, 'VALIDATION_ERROR', 'Некорректные параметры запроса.');
}

function userNotFound() {
  return new ApiError(404, 'USER_NOT_FOUND', 'Пользователь не найден.');
}

function blockingForbidden() {
  return new ApiError(409, 'BLOCKING_FORBIDDEN', 'Нельзя заблокировать свою учётную запись или администратора.');
}

function userPreview(user, solvedTasks) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    isBlocked: user.isBlocked,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
    solvedTasks
  };
}

function sevenDaysAgo(now) {
  return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
}

export class AdminService {
  constructor({ User, Task, Submission, now = () => new Date() }) {
    this.User = User;
    this.Task = Task;
    this.Submission = Submission;
    this.now = now;
  }

  async listUsers(filters = {}) {
    const { page, query } = this.userFilters(filters);
    const where = query ? {
      [Op.or]: [
        { username: { [Op.like]: `%${query}%` } },
        { email: { [Op.like]: `%${query}%` } }
      ]
    } : undefined;
    const result = await this.User.findAndCountAll({
      where,
      attributes: ['id', 'username', 'email', 'role', 'isBlocked', 'createdAt', 'lastLoginAt'],
      order: [['createdAt', 'DESC'], ['id', 'DESC']],
      limit: pageSize,
      offset: (page - 1) * pageSize
    });
    const userIds = result.rows.map((user) => user.id);
    const correctSubmissions = userIds.length === 0 ? [] : await this.Submission.findAll({
      where: { userId: userIds, status: 'correct' },
      attributes: ['userId', 'taskId']
    });
    const solvedByUser = new Map();
    for (const submission of correctSubmissions) {
      const solved = solvedByUser.get(submission.userId) ?? new Set();
      solved.add(submission.taskId);
      solvedByUser.set(submission.userId, solved);
    }

    return {
      users: result.rows.map((user) => userPreview(user, solvedByUser.get(user.id)?.size ?? 0)),
      page,
      total: result.count,
      totalPages: Math.ceil(result.count / pageSize)
    };
  }

  async setBlocked(userId, isBlocked, actorId) {
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw userNotFound();
    }
    const user = await this.User.findByPk(userId);
    if (!user) {
      throw userNotFound();
    }
    if (isBlocked && (user.id === actorId || user.role === 'admin')) {
      throw blockingForbidden();
    }
    await user.update({ isBlocked });
    return userPreview(user, 0);
  }

  async stats() {
    const since = sevenDaysAgo(this.now());
    const [totalUsers, newUsers, activeUsers, totalSubmissions, recentSubmissions, correctSubmissions, submissions] = await Promise.all([
      this.User.count(),
      this.User.count({ where: { createdAt: { [Op.gte]: since } } }),
      this.User.count({ where: { lastLoginAt: { [Op.gte]: since } } }),
      this.Submission.count(),
      this.Submission.count({ where: { submittedAt: { [Op.gte]: since } } }),
      this.Submission.count({ where: { status: 'correct' } }),
      this.Submission.findAll({ attributes: ['taskId', 'status'] })
    ]);
    const taskStats = new Map();
    for (const submission of submissions) {
      const task = taskStats.get(submission.taskId) ?? { attempts: 0, correct: 0, incorrect: 0, error: 0 };
      task.attempts += 1;
      task[submission.status] += 1;
      taskStats.set(submission.taskId, task);
    }
    const taskIds = [...taskStats.keys()];
    const tasks = taskIds.length === 0 ? [] : await this.Task.findAll({
      where: { id: taskIds },
      attributes: ['id', 'title']
    });
    const hardestTasks = tasks.map((task) => {
      const metrics = taskStats.get(task.id);
      return {
        id: task.id,
        title: task.title,
        ...metrics,
        successRate: Math.round((metrics.correct / metrics.attempts) * 100)
      };
    }).sort((left, right) => left.successRate - right.successRate || right.attempts - left.attempts || left.id - right.id)
      .slice(0, hardestTasksLimit);

    return {
      users: { total: totalUsers, newLast7Days: newUsers, activeLast7Days: activeUsers },
      submissions: {
        total: totalSubmissions,
        last7Days: recentSubmissions,
        correctRate: totalSubmissions === 0 ? 0 : Math.round((correctSubmissions / totalSubmissions) * 100)
      },
      hardestTasks
    };
  }

  userFilters(filters) {
    const page = filters.page === undefined ? 1 : Number(filters.page);
    const query = filters.q === undefined ? '' : filters.q;
    if (!Number.isSafeInteger(page) || page <= 0 || typeof query !== 'string' || query.length > 100) {
      throw invalidFilter();
    }
    return { page, query: query.trim() };
  }
}
