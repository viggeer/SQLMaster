import { ApiError } from '../middleware/errors.js';

function taskNotFound() {
  return new ApiError(404, 'TASK_NOT_FOUND', 'Задание не найдено.');
}

function taskPreview(task) {
  return {
    id: task.id,
    topicId: task.topicId,
    datasetId: task.datasetId,
    title: task.title,
    difficulty: task.difficulty,
    orderIndex: task.orderIndex
  };
}

export class TaskCheckService {
  constructor({ Task, TaskHint, Dataset, Submission, sqlGuard, sqlExecutor, resultComparator, datasetService }) {
    this.Task = Task;
    this.TaskHint = TaskHint;
    this.Dataset = Dataset;
    this.Submission = Submission;
    this.sqlGuard = sqlGuard;
    this.sqlExecutor = sqlExecutor;
    this.resultComparator = resultComparator;
    this.datasetService = datasetService;
  }

  async list(userId, filters = {}) {
    const where = { isPublished: true };
    if (filters.topicId) {
      where.topicId = filters.topicId;
    }
    if (filters.difficulty) {
      where.difficulty = filters.difficulty;
    }
    const tasks = await this.Task.findAll({
      where,
      attributes: ['id', 'topicId', 'datasetId', 'title', 'difficulty', 'orderIndex'],
      order: [['topicId', 'ASC'], ['orderIndex', 'ASC'], ['id', 'ASC']]
    });
    const correct = await this.Submission.findAll({
      where: { userId, status: 'correct' },
      attributes: ['taskId']
    });
    const solvedIds = new Set(correct.map((submission) => submission.taskId));
    return tasks
      .filter((task) => filters.status !== 'solved' || solvedIds.has(task.id))
      .filter((task) => filters.status !== 'unsolved' || !solvedIds.has(task.id))
      .map((task) => ({ ...taskPreview(task), solved: solvedIds.has(task.id) }));
  }

  async task(taskId, user) {
    const task = await this.publishedTask(taskId);
    const dataset = await this.dataset(task.datasetId);
    const [schema, expectedResult, hints] = await Promise.all([
      this.datasetService.schemaOf(dataset.id, user),
      this.sqlExecutor.run(task.referenceQuery, { context: 'readonly', schema: `ds_${dataset.code}` }),
      this.TaskHint.findAll({
        where: { taskId: task.id },
        attributes: ['step', 'content'],
        order: [['step', 'ASC']]
      })
    ]);
    return {
      ...taskPreview(task),
      description: task.description,
      isOrderSignificant: task.isOrderSignificant,
      schema,
      expectedResult,
      hints
    };
  }

  async run(taskId, sql) {
    const task = await this.publishedTask(taskId);
    const dataset = await this.dataset(task.datasetId);
    this.sqlGuard.validate(sql, 'readonly');
    return this.sqlExecutor.run(sql, { context: 'readonly', schema: `ds_${dataset.code}` });
  }

  async submit(taskId, userId, sql) {
    const task = await this.publishedTask(taskId);
    try {
      const dataset = await this.dataset(task.datasetId);
      this.sqlGuard.validate(sql, 'readonly');
      const actual = await this.sqlExecutor.run(sql, { context: 'readonly', schema: `ds_${dataset.code}` });
      const expected = await this.sqlExecutor.run(task.referenceQuery, { context: 'readonly', schema: `ds_${dataset.code}` });
      const comparison = this.resultComparator.compare(actual, expected, task.isOrderSignificant);
      await this.Submission.create({
        userId,
        taskId: task.id,
        code: sql,
        status: comparison.status,
        feedback: comparison.feedback,
        executionTimeMs: actual.executionTimeMs
      });
      return { ...comparison, result: actual };
    } catch (error) {
      if (error instanceof ApiError) {
        await this.Submission.create({ userId, taskId: task.id, code: sql, status: 'error', feedback: error.message, executionTimeMs: null });
        return { status: 'error', feedback: error.message };
      }
      throw error;
    }
  }

  async publishedTask(taskId) {
    const task = await this.Task.findOne({ where: { id: taskId, isPublished: true } });
    if (!task) {
      throw taskNotFound();
    }
    return task;
  }

  async dataset(datasetId) {
    const dataset = await this.Dataset.findByPk(datasetId);
    if (!dataset) {
      throw taskNotFound();
    }
    return dataset;
  }
}
