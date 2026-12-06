import { ApiError } from '../middleware/errors.js';

const pageSize = 20;

function invalidFilter() {
  return new ApiError(400, 'VALIDATION_ERROR', 'Некорректные параметры запроса.');
}

function submissionNotFound() {
  return new ApiError(404, 'SUBMISSION_NOT_FOUND', 'Попытка не найдена.');
}

function percentage(solved, total) {
  return total === 0 ? 0 : Math.round((solved / total) * 100);
}

function taskPreview(task) {
  return { id: task.id, title: task.title, difficulty: task.difficulty };
}

export class ProgressService {
  constructor({ Topic, Task, Submission }) {
    this.Topic = Topic;
    this.Task = Task;
    this.Submission = Submission;
  }

  async summary(userId) {
    const [topics, tasks, submissions] = await Promise.all([
      this.Topic.findAll({
        where: { isPublished: true },
        attributes: ['id', 'title'],
        order: [['orderIndex', 'ASC'], ['id', 'ASC']]
      }),
      this.Task.findAll({
        where: { isPublished: true },
        attributes: ['id', 'topicId', 'difficulty']
      }),
      this.Submission.findAll({ where: { userId }, attributes: ['taskId', 'status'] })
    ]);
    const taskIds = new Set(tasks.map((task) => task.id));
    const solvedIds = new Set(submissions
      .filter((submission) => submission.status === 'correct' && taskIds.has(submission.taskId))
      .map((submission) => submission.taskId));
    const group = (items) => {
      const solved = items.filter((task) => solvedIds.has(task.id)).length;
      return { solved, total: items.length, percent: percentage(solved, items.length) };
    };

    const byTopic = topics
      .map((topic) => ({
        id: topic.id,
        title: topic.title,
        ...group(tasks.filter((task) => task.topicId === topic.id))
      }))
      .filter((topic) => topic.total > 0);
    const difficulties = ['beginner', 'intermediate', 'advanced']
      .map((difficulty) => ({ difficulty, ...group(tasks.filter((task) => task.difficulty === difficulty)) }))
      .filter((difficulty) => difficulty.total > 0);

    return {
      overall: { ...group(tasks), attempts: submissions.length },
      topics: byTopic,
      difficulties
    };
  }

  async history(userId, filters = {}) {
    const { taskId, page } = this.historyFilters(filters);
    const where = { userId };
    if (taskId) {
      where.taskId = taskId;
    }
    const result = await this.Submission.findAndCountAll({
      where,
      attributes: ['id', 'taskId', 'status', 'feedback', 'executionTimeMs', 'submittedAt'],
      order: [['submittedAt', 'DESC'], ['id', 'DESC']],
      limit: pageSize,
      offset: (page - 1) * pageSize
    });
    const taskIds = [...new Set(result.rows.map((submission) => submission.taskId))];
    const tasks = taskIds.length === 0 ? [] : await this.Task.findAll({
      where: { id: taskIds },
      attributes: ['id', 'title', 'difficulty']
    });
    const taskById = new Map(tasks.map((task) => [task.id, taskPreview(task)]));

    return {
      submissions: result.rows.map((submission) => ({
        id: submission.id,
        task: taskById.get(submission.taskId) ?? null,
        status: submission.status,
        feedback: submission.feedback,
        executionTimeMs: submission.executionTimeMs,
        submittedAt: submission.submittedAt
      })),
      page,
      total: result.count,
      totalPages: Math.ceil(result.count / pageSize)
    };
  }

  async submission(submissionId, userId) {
    if (!Number.isSafeInteger(submissionId) || submissionId <= 0) {
      throw submissionNotFound();
    }
    const submission = await this.Submission.findOne({
      where: { id: submissionId, userId },
      attributes: ['id', 'taskId', 'code', 'status', 'feedback', 'executionTimeMs', 'submittedAt']
    });
    if (!submission) {
      throw submissionNotFound();
    }
    const task = await this.Task.findByPk(submission.taskId, { attributes: ['id', 'title', 'difficulty'] });
    return {
      id: submission.id,
      task: task ? taskPreview(task) : null,
      code: submission.code,
      status: submission.status,
      feedback: submission.feedback,
      executionTimeMs: submission.executionTimeMs,
      submittedAt: submission.submittedAt
    };
  }

  historyFilters(filters) {
    const page = filters.page === undefined ? 1 : Number(filters.page);
    const taskId = filters.taskId === undefined ? undefined : Number(filters.taskId);
    if (!Number.isSafeInteger(page) || page <= 0 || (taskId !== undefined && (!Number.isSafeInteger(taskId) || taskId <= 0))) {
      throw invalidFilter();
    }
    return { page, taskId };
  }
}
