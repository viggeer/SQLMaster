import { createAppConnection } from './mysql-test-utils.js';

describe('T1: фактическая схема sqlmaster', () => {
  let connection;

  beforeAll(async () => {
    connection = await createAppConnection();
  });

  afterAll(async () => {
    await connection?.end();
  });

  test('содержит все таблицы, внешние ключи и индексы', async () => {
    const [tables] = await connection.query(
      `SELECT TABLE_NAME FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = 'sqlmaster' AND TABLE_TYPE = 'BASE TABLE'
       ORDER BY TABLE_NAME`
    );
    expect(tables.map(({ TABLE_NAME: name }) => name)).toEqual([
      'datasets', 'sandboxes', 'submissions', 'task_hints', 'tasks', 'theory_materials', 'topics', 'users'
    ]);

    const [foreignKeys] = await connection.query(
      `SELECT CONSTRAINT_NAME, DELETE_RULE
       FROM information_schema.REFERENTIAL_CONSTRAINTS
       WHERE CONSTRAINT_SCHEMA = 'sqlmaster'
       ORDER BY CONSTRAINT_NAME`
    );
    expect(foreignKeys).toEqual([
      { CONSTRAINT_NAME: 'fk_sandboxes_dataset', DELETE_RULE: 'CASCADE' },
      { CONSTRAINT_NAME: 'fk_sandboxes_user', DELETE_RULE: 'CASCADE' },
      { CONSTRAINT_NAME: 'fk_submissions_task', DELETE_RULE: 'RESTRICT' },
      { CONSTRAINT_NAME: 'fk_submissions_user', DELETE_RULE: 'CASCADE' },
      { CONSTRAINT_NAME: 'fk_task_hints_task', DELETE_RULE: 'CASCADE' },
      { CONSTRAINT_NAME: 'fk_tasks_dataset', DELETE_RULE: 'RESTRICT' },
      { CONSTRAINT_NAME: 'fk_tasks_topic', DELETE_RULE: 'RESTRICT' },
      { CONSTRAINT_NAME: 'fk_theory_materials_dataset', DELETE_RULE: 'RESTRICT' },
      { CONSTRAINT_NAME: 'fk_theory_materials_topic', DELETE_RULE: 'CASCADE' }
    ]);

    const [indexes] = await connection.query(
      `SELECT DISTINCT INDEX_NAME FROM information_schema.STATISTICS
       WHERE TABLE_SCHEMA = 'sqlmaster'
       ORDER BY INDEX_NAME`
    );
    expect(indexes.map(({ INDEX_NAME: name }) => name)).toEqual(expect.arrayContaining([
      'idx_submissions_task', 'idx_submissions_user_submitted', 'idx_submissions_user_task_status',
      'idx_tasks_difficulty', 'idx_tasks_topic_order', 'idx_theory_materials_dataset',
      'idx_theory_materials_topic_order', 'PRIMARY', 'uq_datasets_code', 'uq_sandboxes_schema_name',
      'uq_sandboxes_user_dataset', 'uq_task_hints_task_step', 'uq_users_email', 'uq_users_username'
    ]));
  });
});
