import path from 'node:path';

import { CourseSeedService, readCourseDefinition } from '../../src/services/course-seed-service.js';

const contentDirectory = '/content';
const course = {
  datasetCode: 'shop',
  topics: [{
    title: 'Введение',
    description: 'Начало курса.',
    orderIndex: 1,
    isPublished: true,
    materials: [{
      title: 'Первый запрос',
      file: '01-select.md',
      orderIndex: 1,
      isDemo: true,
      isPublished: true
    }],
    tasks: [{
      title: 'Товары',
      description: 'Выведите товары.',
      difficulty: 'beginner',
      referenceQuery: 'SELECT id FROM products ORDER BY id',
      isOrderSignificant: true,
      orderIndex: 1,
      isPublished: true,
      hints: [{ step: 1, content: 'Используйте таблицу товаров.' }],
      incorrectQueries: ['SELECT name FROM products']
    }]
  }]
};

function read(filePath) {
  if (filePath === path.join(contentDirectory, 'course.json')) return JSON.stringify(course);
  if (filePath === path.join(contentDirectory, '01-select.md')) return '# Первый запрос';
  throw new Error('Файл не найден.');
}

function createContentService(existing = {}, actualResult = { columns: [{ name: 'id', type: 'INT' }], rows: [[2]], truncated: false }) {
  const calls = [];
  let nextId = 10;
  const expectedResult = { columns: [{ name: 'id', type: 'INT' }], rows: [[1]], truncated: false };
  const create = (name) => async (attributes) => {
    const result = { id: nextId++, ...attributes, ...(name === 'createTask' ? { expectedResult } : {}) };
    calls.push([name, result]);
    return result;
  };
  const update = (name) => async (id, attributes) => {
    const result = { id, ...attributes, ...(name === 'updateTask' ? { expectedResult } : {}) };
    calls.push([name, result]);
    return result;
  };
  return {
    calls,
    listTopics: async () => existing.topics ?? [],
    listMaterials: async () => existing.materials ?? [],
    listTasks: async () => existing.tasks ?? [],
    createTopic: create('createTopic'),
    updateTopic: update('updateTopic'),
    createMaterial: create('createMaterial'),
    updateMaterial: update('updateMaterial'),
    createTask: create('createTask'),
    updateTask: update('updateTask'),
    sqlGuard: { validate: () => undefined },
    sqlExecutor: { run: async () => actualResult }
  };
}

describe('CourseSeedService', () => {
  test('загружает Markdown и создаёт курс через сервис управления контентом', async () => {
    const contentService = createContentService();
    const service = new CourseSeedService({
      contentDirectory,
      Dataset: { findOne: async () => ({ id: 3, code: 'shop' }) },
      contentService,
      read
    });

    await expect(service.seed()).resolves.toEqual({ topicCount: 1, materialCount: 1, taskCount: 1 });
    expect(contentService.calls).toEqual([
      ['createTopic', expect.objectContaining({ title: 'Введение', orderIndex: 1 })],
      ['createMaterial', expect.objectContaining({ topicId: 10, datasetId: 3, content: '# Первый запрос' })],
      ['createTask', expect.objectContaining({ topicId: 10, datasetId: 3, hints: course.topics[0].tasks[0].hints })]
    ]);
  });

  test('повторный запуск обновляет существующие элементы без создания дублей', async () => {
    const contentService = createContentService({
      topics: [{ id: 1, title: 'Введение', orderIndex: 1 }],
      materials: [{ id: 2, topicId: 1, title: 'Первый запрос', orderIndex: 1 }],
      tasks: [{ id: 3, topicId: 1, title: 'Товары', orderIndex: 1 }]
    });
    const service = new CourseSeedService({
      contentDirectory,
      Dataset: { findOne: async () => ({ id: 3, code: 'shop' }) },
      contentService,
      read
    });

    await service.seed();

    expect(contentService.calls.map(([name]) => name)).toEqual(['updateTopic', 'updateMaterial', 'updateTask']);
  });

  test('отклоняет некорректное описание курса до обращения к базе данных', async () => {
    const duplicateOrder = { ...course, topics: [...course.topics, { ...course.topics[0] }] };

    await expect(readCourseDefinition(contentDirectory, async () => JSON.stringify(duplicateOrder)))
      .rejects.toThrow('повторяется порядок');
  });

  test('сообщает об отсутствующем наборе данных', async () => {
    const service = new CourseSeedService({
      contentDirectory,
      Dataset: { findOne: async () => null },
      contentService: createContentService(),
      read
    });

    await expect(service.seed()).rejects.toThrow('набор данных «shop» не найден');
  });

  test('отклоняет проверочный запрос, совпадающий с эталоном', async () => {
    const identicalResult = { columns: [{ name: 'id', type: 'INT' }], rows: [[1]], truncated: false };
    const service = new CourseSeedService({
      contentDirectory,
      Dataset: { findOne: async () => ({ id: 3, code: 'shop' }) },
      contentService: createContentService({}, identicalResult),
      read
    });

    await expect(service.seed()).rejects.toThrow('должен дать статус incorrect');
  });
});
