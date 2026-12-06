import { Op } from 'sequelize';

import { ApiError } from '../middleware/errors.js';

const materialAttributes = ['id', 'topicId', 'datasetId', 'title', 'content', 'orderIndex', 'isDemo'];
const materialPreviewAttributes = ['id', 'topicId', 'title', 'orderIndex', 'isDemo'];

function materialPreview(material) {
  return {
    id: material.id,
    title: material.title,
    orderIndex: material.orderIndex,
    isDemo: material.isDemo
  };
}

export class ContentService {
  constructor({ Topic, TheoryMaterial, Task }) {
    this.Topic = Topic;
    this.TheoryMaterial = TheoryMaterial;
    this.Task = Task;
  }

  async listTopics() {
    const topics = await this.Topic.findAll({
      where: { isPublished: true },
      attributes: ['id', 'title', 'description', 'orderIndex'],
      order: [['orderIndex', 'ASC'], ['id', 'ASC']]
    });

    return Promise.all(topics.map(async (topic) => ({
      ...topic.get(),
      materialCount: await this.TheoryMaterial.count({ where: { topicId: topic.id, isPublished: true } }),
      taskCount: await this.Task.count({ where: { topicId: topic.id, isPublished: true } })
    })));
  }

  async topic(topicId) {
    const topic = await this.Topic.findOne({
      where: { id: topicId, isPublished: true },
      attributes: ['id', 'title', 'description', 'orderIndex']
    });
    if (!topic) {
      throw new ApiError(404, 'TOPIC_NOT_FOUND', 'Тема не найдена.');
    }

    const [materials, tasks] = await Promise.all([
      this.TheoryMaterial.findAll({
        where: { topicId, isPublished: true },
        attributes: materialPreviewAttributes,
        order: [['orderIndex', 'ASC'], ['id', 'ASC']]
      }),
      this.Task.findAll({
        where: { topicId, isPublished: true },
        attributes: ['id', 'title', 'difficulty', 'orderIndex'],
        order: [['orderIndex', 'ASC'], ['id', 'ASC']]
      })
    ]);

    return { ...topic.get(), materials, tasks };
  }

  async demoMaterials() {
    return this.TheoryMaterial.findAll({
      where: { isDemo: true, isPublished: true },
      attributes: materialPreviewAttributes,
      order: [['topicId', 'ASC'], ['orderIndex', 'ASC'], ['id', 'ASC']]
    });
  }

  async material(materialId, user) {
    const material = await this.TheoryMaterial.findOne({
      where: this.materialAccessWhere(materialId, user),
      attributes: materialAttributes
    });
    if (!material) {
      throw new ApiError(404, 'MATERIAL_NOT_FOUND', 'Материал не найден.');
    }

    const neighbours = await this.TheoryMaterial.findAll({
      where: this.materialAccessWhere(undefined, user, material.topicId),
      attributes: materialPreviewAttributes,
      order: [['orderIndex', 'ASC'], ['id', 'ASC']]
    });
    const index = neighbours.findIndex((item) => item.id === material.id);

    return {
      ...material.get(),
      previous: index > 0 ? materialPreview(neighbours[index - 1]) : null,
      next: index < neighbours.length - 1 ? materialPreview(neighbours[index + 1]) : null
    };
  }

  async search(query, user) {
    const term = query.trim();
    if (!term) {
      return [];
    }

    return this.TheoryMaterial.findAll({
      where: {
        ...this.materialAccessWhere(undefined, user),
        [Op.or]: [
          { title: { [Op.like]: `%${term}%` } },
          { content: { [Op.like]: `%${term}%` } }
        ]
      },
      attributes: materialPreviewAttributes,
      order: [['topicId', 'ASC'], ['orderIndex', 'ASC'], ['id', 'ASC']]
    });
  }

  materialAccessWhere(materialId, user, topicId) {
    const where = { isPublished: true };
    if (!user) {
      where.isDemo = true;
    }
    if (materialId !== undefined) {
      where.id = materialId;
    }
    if (topicId !== undefined) {
      where.topicId = topicId;
    }
    return where;
  }
}
