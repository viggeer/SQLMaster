import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  applySchemaStatements,
  createSchemaStatements,
  ensureDevelopmentEnvironment
} from '../../../scripts/db-schema.js';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.resolve(currentDirectory, '../../../db/schema.sql');

describe('db:schema', () => {
  test('содержит восемь таблиц, необходимые типы и ограничения', async () => {
    const schema = await readFile(schemaPath, 'utf8');

    expect(schema.match(/CREATE TABLE IF NOT EXISTS/g)).toHaveLength(8);
    expect(schema).toContain("`role` ENUM('student', 'admin')");
    expect(schema).toContain("`difficulty` ENUM('beginner', 'intermediate', 'advanced')");
    expect(schema).toContain("`status` ENUM('correct', 'incorrect', 'error')");
    expect(schema).toContain('`init_script` MEDIUMTEXT NOT NULL');
    expect(schema).toContain('`execution_time_ms` INT UNSIGNED NULL');
    expect(schema).toContain("CHECK (`code` REGEXP '^[a-z][a-z0-9_]{1,29}$')");
  });

  test('задаёт правила удаления и все требуемые индексы', async () => {
    const schema = await readFile(schemaPath, 'utf8');

    expect(schema).toContain('`fk_task_hints_task`\n    FOREIGN KEY (`task_id`) REFERENCES `sqlmaster`.`tasks` (`id`) ON DELETE CASCADE');
    expect(schema).toContain('`fk_submissions_user`\n    FOREIGN KEY (`user_id`) REFERENCES `sqlmaster`.`users` (`id`) ON DELETE CASCADE');
    expect(schema).toContain('`fk_submissions_task`\n    FOREIGN KEY (`task_id`) REFERENCES `sqlmaster`.`tasks` (`id`) ON DELETE RESTRICT');
    expect(schema).toContain('`fk_theory_materials_topic`\n    FOREIGN KEY (`topic_id`) REFERENCES `sqlmaster`.`topics` (`id`) ON DELETE CASCADE');
    expect(schema).toContain('`fk_theory_materials_dataset`\n    FOREIGN KEY (`dataset_id`) REFERENCES `sqlmaster`.`datasets` (`id`) ON DELETE RESTRICT');
    expect(schema).toContain('`fk_tasks_topic`\n    FOREIGN KEY (`topic_id`) REFERENCES `sqlmaster`.`topics` (`id`) ON DELETE RESTRICT');
    expect(schema).toContain('`fk_tasks_dataset`\n    FOREIGN KEY (`dataset_id`) REFERENCES `sqlmaster`.`datasets` (`id`) ON DELETE RESTRICT');
    expect(schema).toContain('`fk_sandboxes_user`\n    FOREIGN KEY (`user_id`) REFERENCES `sqlmaster`.`users` (`id`) ON DELETE CASCADE');
    expect(schema).toContain('`fk_sandboxes_dataset`\n    FOREIGN KEY (`dataset_id`) REFERENCES `sqlmaster`.`datasets` (`id`) ON DELETE CASCADE');
    expect(schema).toContain('`idx_theory_materials_topic_order` (`topic_id`, `order_index`)');
    expect(schema).toContain('`uq_task_hints_task_step` (`task_id`, `step`)');
    expect(schema).toContain('`idx_tasks_topic_order` (`topic_id`, `order_index`)');
    expect(schema).toContain('`idx_tasks_difficulty` (`difficulty`)');
    expect(schema).toContain('`idx_submissions_user_submitted` (`user_id`, `submitted_at`)');
    expect(schema).toContain('`idx_submissions_task` (`task_id`)');
    expect(schema).toContain('`idx_submissions_user_task_status` (`user_id`, `task_id`, `status`)');
    expect(schema).toContain('`uq_sandboxes_user_dataset` (`user_id`, `dataset_id`)');
    expect(schema).toContain('`uq_sandboxes_schema_name` (`schema_name`)');
  });

  test('разделяет инструкции схемы и выполняет их последовательно', () => {
    const statements = createSchemaStatements('-- SQLMASTER_STATEMENT\nFIRST\n-- SQLMASTER_STATEMENT\nSECOND');
    const queries = [];
    const connection = {
      query: async (statement) => {
        queries.push(statement);
      }
    };

    return applySchemaStatements(connection, statements).then(() => {
      expect(queries).toEqual(['FIRST', 'SECOND']);
    });
  });

  test('запрещает сброс схемы вне development', () => {
    expect(() => ensureDevelopmentEnvironment('production')).toThrow('только в окружении development');
    expect(() => ensureDevelopmentEnvironment('development')).not.toThrow();
  });
});
