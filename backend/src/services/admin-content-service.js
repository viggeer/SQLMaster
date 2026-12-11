import { ApiError } from '../middleware/errors.js';
import { validateDatasetInitScript } from './dataset-init-script.js';

function notFound(type) {
  const messages = {
    TOPIC: 'Тема не найдена.',
    MATERIAL: 'Материал не найден.',
    TASK: 'Задание не найдено.',
    DATASET: 'Набор данных не найден.'
  };
  return new ApiError(404, `${type}_NOT_FOUND`, messages[type]);
}

function conflict() {
  return new ApiError(409, 'DEPENDENCY_EXISTS', 'Невозможно удалить объект, пока на него есть ссылки.');
}

function validationError(message) {
  return new ApiError(400, 'VALIDATION_ERROR', message);
}

function topicView(topic) {
  return {
    id: topic.id,
    title: topic.title,
    description: topic.description,
    orderIndex: topic.orderIndex,
    isPublished: topic.isPublished
  };
}

function materialView(material) {
  return {
    id: material.id,
    topicId: material.topicId,
    datasetId: material.datasetId,
    title: material.title,
    content: material.content,
    orderIndex: material.orderIndex,
    isDemo: material.isDemo,
    isPublished: material.isPublished
  };
}

function datasetView(dataset) {
  return {
    id: dataset.id,
    code: dataset.code,
    title: dataset.title,
    description: dataset.description,
    initScript: dataset.initScript
  };
}

function taskView(task, hints = []) {
  return {
    id: task.id,
    topicId: task.topicId,
    datasetId: task.datasetId,
    title: task.title,
    description: task.description,
    difficulty: task.difficulty,
    referenceQuery: task.referenceQuery,
    isOrderSignificant: task.isOrderSignificant,
    orderIndex: task.orderIndex,
    isPublished: task.isPublished,
    hints
  };
}

function errorIsForeignKey(error) {
  return error?.name === 'SequelizeForeignKeyConstraintError' || error?.parent?.code === 'ER_ROW_IS_REFERENCED_2';
}

export class AdminContentService {
  constructor({ Topic, TheoryMaterial, Task, TaskHint, Dataset, Submission, sqlGuard, sqlExecutor }) {
    Object.assign(this, { Topic, TheoryMaterial, Task, TaskHint, Dataset, Submission, sqlGuard, sqlExecutor });
  }

  async listTopics() {
    const topics = await this.Topic.findAll({ order: [['orderIndex', 'ASC'], ['id', 'ASC']] });
    return topics.map(topicView);
  }

  async createTopic(attributes) {
    return topicView(await this.Topic.create(attributes));
  }

  async updateTopic(id, attributes) {
    const topic = await this.topic(id);
    await topic.update(attributes);
    return topicView(topic);
  }

  async deleteTopic(id) {
    const topic = await this.topic(id);
    if (await this.Task.count({ where: { topicId: id } })) {
      throw conflict();
    }
    await this.destroy(topic);
  }

  async listMaterials() {
    const materials = await this.TheoryMaterial.findAll({ order: [['topicId', 'ASC'], ['orderIndex', 'ASC'], ['id', 'ASC']] });
    return materials.map(materialView);
  }

  async createMaterial(attributes) {
    await this.requireTopic(attributes.topicId);
    await this.requireDatasetIfPresent(attributes.datasetId);
    return materialView(await this.TheoryMaterial.create(attributes));
  }

  async updateMaterial(id, attributes) {
    const material = await this.material(id);
    await this.requireTopic(attributes.topicId);
    await this.requireDatasetIfPresent(attributes.datasetId);
    await material.update(attributes);
    return materialView(material);
  }

  async deleteMaterial(id) {
    await this.destroy(await this.material(id));
  }

  async listDatasets() {
    const datasets = await this.Dataset.findAll({ order: [['title', 'ASC'], ['id', 'ASC']] });
    return datasets.map(datasetView);
  }

  async createDataset(attributes) {
    this.validateInitScript(attributes.initScript);
    return datasetView(await this.Dataset.create(attributes));
  }

  async updateDataset(id, attributes) {
    const dataset = await this.dataset(id);
    this.validateInitScript(attributes.initScript);
    await dataset.update(attributes);
    return datasetView(dataset);
  }

  async deleteDataset(id) {
    const dataset = await this.dataset(id);
    const [taskCount, materialCount] = await Promise.all([
      this.Task.count({ where: { datasetId: id } }),
      this.TheoryMaterial.count({ where: { datasetId: id } })
    ]);
    if (taskCount || materialCount) {
      throw conflict();
    }
    await this.destroy(dataset);
  }

  async listTasks() {
    const tasks = await this.Task.findAll({ order: [['topicId', 'ASC'], ['orderIndex', 'ASC'], ['id', 'ASC']] });
    const hints = await this.TaskHint.findAll({ order: [['taskId', 'ASC'], ['step', 'ASC']] });
    const hintsByTask = new Map();
    for (const hint of hints) {
      const values = hintsByTask.get(hint.taskId) ?? [];
      values.push({ step: hint.step, content: hint.content });
      hintsByTask.set(hint.taskId, values);
    }
    return tasks.map((task) => taskView(task, hintsByTask.get(task.id) ?? []));
  }

  async createTask(attributes) {
    const preview = await this.validateTask(attributes);
    const task = await this.Task.create(this.taskAttributes(attributes));
    await this.replaceHints(task.id, attributes.hints);
    return { ...taskView(task, attributes.hints), expectedResult: preview };
  }

  async updateTask(id, attributes) {
    const task = await this.task(id);
    const preview = await this.validateTask(attributes);
    await task.update(this.taskAttributes(attributes));
    await this.replaceHints(task.id, attributes.hints);
    return { ...taskView(task, attributes.hints), expectedResult: preview };
  }

  async deleteTask(id) {
    const task = await this.task(id);
    if (await this.Submission.count({ where: { taskId: id } })) {
      throw conflict();
    }
    await this.destroy(task);
  }

  async topic(id) {
    const topic = await this.Topic.findByPk(id);
    if (!topic) throw notFound('TOPIC');
    return topic;
  }

  async material(id) {
    const material = await this.TheoryMaterial.findByPk(id);
    if (!material) throw notFound('MATERIAL');
    return material;
  }

  async dataset(id) {
    const dataset = await this.Dataset.findByPk(id);
    if (!dataset) throw notFound('DATASET');
    return dataset;
  }

  async task(id) {
    const task = await this.Task.findByPk(id);
    if (!task) throw notFound('TASK');
    return task;
  }

  async requireTopic(id) {
    await this.topic(id);
  }

  async requireDatasetIfPresent(id) {
    if (id !== null) await this.dataset(id);
  }

  async validateTask(attributes) {
    await Promise.all([this.requireTopic(attributes.topicId), this.dataset(attributes.datasetId)]);
    this.validateHints(attributes.hints);
    this.sqlGuard.validate(attributes.referenceQuery, 'readonly');
    const dataset = await this.dataset(attributes.datasetId);
    const result = await this.sqlExecutor.run(attributes.referenceQuery, { context: 'readonly', schema: `ds_${dataset.code}` });
    if (result.truncated || result.columns.length === 0 || result.rowCount < 1 || result.rowCount > 100) {
      throw validationError('Эталонный запрос должен вернуть от 1 до 100 строк и хотя бы один столбец.');
    }
    return result;
  }

  validateHints(hints) {
    if (!Array.isArray(hints) || hints.length < 1 || hints.length > 3) {
      throw validationError('Добавьте от одной до трёх подсказок.');
    }
    const steps = new Set();
    for (const hint of hints) {
      if (!Number.isInteger(hint.step) || hint.step < 1 || hint.step > 3 || !hint.content?.trim() || steps.has(hint.step)) {
        throw validationError('Подсказки должны быть непустыми и иметь уникальные шаги от 1 до 3.');
      }
      steps.add(hint.step);
    }
  }

  validateInitScript(script) {
    try {
      validateDatasetInitScript(script);
    } catch {
      throw validationError('Некорректный скрипт инициализации набора данных.');
    }
  }

  taskAttributes(attributes) {
    return {
      topicId: attributes.topicId,
      datasetId: attributes.datasetId,
      title: attributes.title,
      description: attributes.description,
      difficulty: attributes.difficulty,
      referenceQuery: attributes.referenceQuery,
      isOrderSignificant: attributes.isOrderSignificant,
      orderIndex: attributes.orderIndex,
      isPublished: attributes.isPublished
    };
  }

  async replaceHints(taskId, hints) {
    await this.TaskHint.destroy({ where: { taskId } });
    await this.TaskHint.bulkCreate(hints.map((hint) => ({ taskId, step: hint.step, content: hint.content })));
  }

  async destroy(model) {
    try {
      await model.destroy();
    } catch (error) {
      if (errorIsForeignKey(error)) throw conflict();
      throw error;
    }
  }
}
