import { DataTypes } from 'sequelize';

export function createModels(sequelize) {
  const commonOptions = {
    timestamps: false
  };
  const User = sequelize.define('User', {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    username: { type: DataTypes.STRING(50), allowNull: false },
    email: { type: DataTypes.STRING(100), allowNull: false },
    passwordHash: { type: DataTypes.STRING(255), allowNull: false, field: 'password_hash' },
    role: { type: DataTypes.ENUM('student', 'admin'), allowNull: false, defaultValue: 'student' },
    isBlocked: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'is_blocked' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' },
    lastLoginAt: { type: DataTypes.DATE, allowNull: true, field: 'last_login_at' }
  }, { ...commonOptions, tableName: 'users' });
  const Topic = sequelize.define('Topic', {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    title: { type: DataTypes.STRING(100), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: false },
    orderIndex: { type: DataTypes.INTEGER, allowNull: false, field: 'order_index' },
    isPublished: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'is_published' }
  }, { ...commonOptions, tableName: 'topics' });
  const Dataset = sequelize.define('Dataset', {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    code: { type: DataTypes.STRING(30), allowNull: false },
    title: { type: DataTypes.STRING(100), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: false },
    initScript: { type: DataTypes.TEXT('medium'), allowNull: false, field: 'init_script' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' }
  }, { ...commonOptions, tableName: 'datasets' });
  const TheoryMaterial = sequelize.define('TheoryMaterial', {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    topicId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, field: 'topic_id' },
    datasetId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, field: 'dataset_id' },
    title: { type: DataTypes.STRING(200), allowNull: false },
    content: { type: DataTypes.TEXT, allowNull: false },
    orderIndex: { type: DataTypes.INTEGER, allowNull: false, field: 'order_index' },
    isDemo: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'is_demo' },
    isPublished: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'is_published' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' }
  }, { ...commonOptions, tableName: 'theory_materials' });
  const Task = sequelize.define('Task', {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    topicId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, field: 'topic_id' },
    datasetId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, field: 'dataset_id' },
    title: { type: DataTypes.STRING(200), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: false },
    difficulty: { type: DataTypes.ENUM('beginner', 'intermediate', 'advanced'), allowNull: false },
    referenceQuery: { type: DataTypes.TEXT, allowNull: false, field: 'reference_query' },
    isOrderSignificant: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'is_order_significant' },
    orderIndex: { type: DataTypes.INTEGER, allowNull: false, field: 'order_index' },
    isPublished: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'is_published' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' }
  }, { ...commonOptions, tableName: 'tasks' });
  const TaskHint = sequelize.define('TaskHint', {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    taskId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, field: 'task_id' },
    step: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false },
    content: { type: DataTypes.TEXT, allowNull: false }
  }, { ...commonOptions, tableName: 'task_hints' });
  const Submission = sequelize.define('Submission', {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, field: 'user_id' },
    taskId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, field: 'task_id' },
    code: { type: DataTypes.TEXT, allowNull: false },
    status: { type: DataTypes.ENUM('correct', 'incorrect', 'error'), allowNull: false },
    feedback: { type: DataTypes.TEXT, allowNull: true },
    executionTimeMs: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, field: 'execution_time_ms' },
    submittedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'submitted_at' }
  }, { ...commonOptions, tableName: 'submissions' });
  const Sandbox = sequelize.define('Sandbox', {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, field: 'user_id' },
    datasetId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, field: 'dataset_id' },
    schemaName: { type: DataTypes.STRING(64), allowNull: false, field: 'schema_name' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' }
  }, { ...commonOptions, tableName: 'sandboxes' });

  Topic.hasMany(TheoryMaterial, { foreignKey: 'topicId' });
  TheoryMaterial.belongsTo(Topic, { foreignKey: 'topicId' });
  Dataset.hasMany(TheoryMaterial, { foreignKey: 'datasetId' });
  TheoryMaterial.belongsTo(Dataset, { foreignKey: 'datasetId' });
  Topic.hasMany(Task, { foreignKey: 'topicId' });
  Task.belongsTo(Topic, { foreignKey: 'topicId' });
  Dataset.hasMany(Task, { foreignKey: 'datasetId' });
  Task.belongsTo(Dataset, { foreignKey: 'datasetId' });
  Task.hasMany(TaskHint, { foreignKey: 'taskId' });
  TaskHint.belongsTo(Task, { foreignKey: 'taskId' });
  User.hasMany(Submission, { foreignKey: 'userId' });
  Submission.belongsTo(User, { foreignKey: 'userId' });
  Task.hasMany(Submission, { foreignKey: 'taskId' });
  Submission.belongsTo(Task, { foreignKey: 'taskId' });
  User.hasMany(Sandbox, { foreignKey: 'userId' });
  Sandbox.belongsTo(User, { foreignKey: 'userId' });
  Dataset.hasMany(Sandbox, { foreignKey: 'datasetId' });
  Sandbox.belongsTo(Dataset, { foreignKey: 'datasetId' });

  return { User, Topic, Dataset, TheoryMaterial, Task, TaskHint, Submission, Sandbox };
}
