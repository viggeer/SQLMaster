import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { readFile } from 'node:fs/promises';

import { readCourseDefinition } from '../../src/services/course-seed-service.js';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const contentDirectory = path.resolve(currentDirectory, '../../../content');

describe('демо-курс', () => {
  test('содержит утверждённые темы, материалы, демо и распределение сложности', async () => {
    const course = await readCourseDefinition(contentDirectory);
    const materials = course.topics.flatMap((topic) => topic.materials);
    const tasks = course.topics.flatMap((topic) => topic.tasks);
    const levels = Object.groupBy(tasks, ({ difficulty }) => difficulty);

    expect(course.topics).toHaveLength(7);
    expect(materials).toHaveLength(14);
    expect(materials.filter((material) => material.isDemo)).toHaveLength(3);
    expect(tasks).toHaveLength(28);
    expect(levels.beginner).toHaveLength(11);
    expect(levels.intermediate).toHaveLength(9);
    expect(levels.advanced).toHaveLength(8);
    expect(course.topics.at(-1).tasks).toEqual([]);
  });

  test('каждый демо-материал содержит выполняемый SQL-блок', async () => {
    const course = await readCourseDefinition(contentDirectory);
    const demoMaterials = course.topics.flatMap((topic) => topic.materials.filter((material) => material.isDemo));

    const contents = await Promise.all(demoMaterials.map((material) => readFile(path.join(contentDirectory, material.file), 'utf8')));

    expect(contents).toEqual(expect.arrayContaining([
      expect.stringMatching(/```sql demo\s*[\s\S]+?```/)
    ]));
    for (const content of contents) {
      expect(content).toMatch(/```sql demo\s*[\s\S]+?```/);
    }
  });
});
