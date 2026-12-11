import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { z } from 'zod';

import { ResultComparator } from './result-comparator.js';

const hintSchema = z.object({
  step: z.number().int().min(1).max(3),
  content: z.string().trim().min(1)
}).strict();

const materialSchema = z.object({
  title: z.string().trim().min(1),
  file: z.string().trim().min(1),
  orderIndex: z.number().int().positive(),
  isDemo: z.boolean().default(false),
  isPublished: z.boolean().default(true)
}).strict();

const taskSchema = z.object({
  title: z.string().trim().min(1),
  description: z.string().trim().min(1),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced']),
  referenceQuery: z.string().trim().min(1),
  isOrderSignificant: z.boolean().default(false),
  orderIndex: z.number().int().positive(),
  isPublished: z.boolean().default(true),
  hints: z.array(hintSchema).min(1).max(3),
  incorrectQueries: z.array(z.string().trim().min(1)).min(1).max(2)
}).strict();

const topicSchema = z.object({
  title: z.string().trim().min(1),
  description: z.string().trim().min(1),
  orderIndex: z.number().int().positive(),
  isPublished: z.boolean().default(true),
  materials: z.array(materialSchema),
  tasks: z.array(taskSchema)
}).strict();

const courseSchema = z.object({
  datasetCode: z.string().regex(/^[a-z][a-z0-9_]{1,29}$/),
  topics: z.array(topicSchema)
}).strict();

function assertUniqueOrderIndexes(items, name) {
  const indexes = new Set();
  for (const item of items) {
    if (indexes.has(item.orderIndex)) {
      throw new Error(`В ${name} повторяется порядок элементов.`);
    }
    indexes.add(item.orderIndex);
  }
}

function validateCourse(course) {
  const parsed = courseSchema.parse(course);
  assertUniqueOrderIndexes(parsed.topics, 'курсе');
  for (const topic of parsed.topics) {
    assertUniqueOrderIndexes(topic.materials, `материалах темы «${topic.title}»`);
    assertUniqueOrderIndexes(topic.tasks, `заданиях темы «${topic.title}»`);
    const steps = new Set();
    for (const task of topic.tasks) {
      for (const hint of task.hints) {
        if (steps.has(`${task.orderIndex}:${hint.step}`)) {
          throw new Error(`В задании «${task.title}» повторяется шаг подсказки.`);
        }
        steps.add(`${task.orderIndex}:${hint.step}`);
      }
    }
  }
  return parsed;
}

export async function readCourseDefinition(contentDirectory, read = readFile) {
  const source = await read(path.join(contentDirectory, 'course.json'), 'utf8');
  return validateCourse(JSON.parse(source));
}

export class CourseSeedService {
  constructor({ contentDirectory, Dataset, contentService, read = readFile, resultComparator = new ResultComparator() }) {
    Object.assign(this, { contentDirectory, Dataset, contentService, read, resultComparator });
  }

  async seed() {
    const course = await readCourseDefinition(this.contentDirectory, this.read);
    const dataset = await this.Dataset.findOne({ where: { code: course.datasetCode } });
    if (!dataset) {
      throw new Error(`Учебный набор данных «${course.datasetCode}» не найден.`);
    }

    const existingTopics = await this.contentService.listTopics();
    const existingMaterials = await this.contentService.listMaterials();
    const existingTasks = await this.contentService.listTasks();
    let materialCount = 0;
    let taskCount = 0;

    for (const topicDefinition of course.topics) {
      const topic = await this.upsertTopic(topicDefinition, existingTopics);
      const materials = await this.upsertMaterials(topic, topicDefinition.materials, dataset.id, existingMaterials);
      materialCount += materials;
      const tasks = await this.upsertTasks(topic, topicDefinition.tasks, dataset, existingTasks);
      taskCount += tasks;
    }

    return { topicCount: course.topics.length, materialCount, taskCount };
  }

  async upsertTopic(attributes, existingTopics) {
    const existing = existingTopics.find((topic) => topic.title === attributes.title && topic.orderIndex === attributes.orderIndex);
    if (existing) {
      return this.contentService.updateTopic(existing.id, attributes);
    }
    return this.contentService.createTopic(attributes);
  }

  async upsertMaterials(topic, definitions, datasetId, existingMaterials) {
    for (const definition of definitions) {
      const content = await this.read(path.join(this.contentDirectory, definition.file), 'utf8');
      const attributes = { ...definition, content, topicId: topic.id, datasetId };
      const existing = existingMaterials.find((material) => material.topicId === topic.id
        && material.title === definition.title && material.orderIndex === definition.orderIndex);
      if (existing) {
        await this.contentService.updateMaterial(existing.id, attributes);
      } else {
        await this.contentService.createMaterial(attributes);
      }
    }
    return definitions.length;
  }

  async upsertTasks(topic, definitions, dataset, existingTasks) {
    for (const definition of definitions) {
      const attributes = { ...definition, topicId: topic.id, datasetId: dataset.id };
      const existing = existingTasks.find((task) => task.topicId === topic.id
        && task.title === definition.title && task.orderIndex === definition.orderIndex);
      const task = existing
        ? await this.contentService.updateTask(existing.id, attributes)
        : await this.contentService.createTask(attributes);
      await this.verifyIncorrectQueries(definition, task.expectedResult, dataset.code);
    }
    return definitions.length;
  }

  async verifyIncorrectQueries(definition, expectedResult, datasetCode) {
    for (const sql of definition.incorrectQueries) {
      this.contentService.sqlGuard.validate(sql, 'readonly');
      const actualResult = await this.contentService.sqlExecutor.run(sql, {
        context: 'readonly',
        schema: `ds_${datasetCode}`
      });
      const comparison = this.resultComparator.compare(actualResult, expectedResult, definition.isOrderSignificant);
      if (comparison.status !== 'incorrect') {
        throw new Error(`Некорректный проверочный запрос задания «${definition.title}» должен дать статус incorrect.`);
      }
    }
  }
}
