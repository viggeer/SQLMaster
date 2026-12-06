import { ContentService } from '../../src/services/content-service.js';

function record(attributes) {
  return { ...attributes, get: () => ({ ...attributes }) };
}

describe('ContentService', () => {
  const materials = [
    record({ id: 1, topicId: 1, title: 'Демо', content: 'SELECT товары', orderIndex: 1, isDemo: true, isPublished: true }),
    record({ id: 2, topicId: 1, title: 'Полный материал', content: 'JOIN таблицы', orderIndex: 2, isDemo: false, isPublished: true }),
    record({ id: 3, topicId: 1, title: 'Скрытый', content: 'Скрытый текст', orderIndex: 3, isDemo: true, isPublished: false })
  ];
  const service = new ContentService({
    Topic: { findAll: async () => [record({ id: 1, title: 'Тема', description: 'Описание', orderIndex: 1 })] },
    TheoryMaterial: {
      count: async ({ where }) => materials.filter((material) => material.topicId === where.topicId && material.isPublished).length,
      findOne: async ({ where }) => materials.find((material) => Object.entries(where).every(([key, value]) => material[key] === value)) ?? null,
      findAll: async ({ where }) => materials.filter((material) => Object.entries(where).every(([key, value]) => {
        if (key === 'isPublished' || key === 'isDemo' || key === 'topicId') {
          return material[key] === value;
        }
        return true;
      }))
    },
    Task: { count: async () => 4, findAll: async () => [] }
  });

  test('не возвращает гостю недемо-материал', async () => {
    await expect(service.material(2, undefined)).rejects.toMatchObject({
      status: 404,
      code: 'MATERIAL_NOT_FOUND'
    });
  });

  test('возвращает студенту опубликованный недемо-материал и соседей', async () => {
    const material = await service.material(2, { id: 8, role: 'student' });

    expect(material.title).toBe('Полный материал');
    expect(material.previous).toEqual({ id: 1, title: 'Демо', orderIndex: 1, isDemo: true });
    expect(material.next).toBeNull();
  });

  test('считает опубликованные материалы и задания темы', async () => {
    await expect(service.listTopics()).resolves.toEqual([{
      id: 1,
      title: 'Тема',
      description: 'Описание',
      orderIndex: 1,
      materialCount: 2,
      taskCount: 4
    }]);
  });
});
