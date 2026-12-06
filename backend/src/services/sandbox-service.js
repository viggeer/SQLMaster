import { ApiError } from '../middleware/errors.js';

function datasetNotFound() {
  return new ApiError(404, 'DATASET_NOT_FOUND', 'Набор данных не найден.');
}

function datasetPreview(dataset) {
  return {
    id: dataset.id,
    code: dataset.code,
    title: dataset.title,
    description: dataset.description
  };
}

export class SandboxService {
  constructor({ Dataset, sandboxManager, sqlGuard, sqlExecutor }) {
    this.Dataset = Dataset;
    this.sandboxManager = sandboxManager;
    this.sqlGuard = sqlGuard;
    this.sqlExecutor = sqlExecutor;
  }

  async list() {
    const datasets = await this.Dataset.findAll({
      attributes: ['id', 'code', 'title', 'description'],
      order: [['title', 'ASC'], ['id', 'ASC']]
    });
    return datasets.map(datasetPreview);
  }

  async run(datasetId, user, sql) {
    const dataset = await this.dataset(datasetId);
    this.sqlGuard.validate(sql, 'sandbox');
    const sandbox = await this.sandboxManager.ensure(user, dataset);
    return this.sqlExecutor.run(sql, {
      context: 'sandbox',
      schema: sandbox.schemaName,
      userId: user.id
    });
  }

  async reset(datasetId, user) {
    const dataset = await this.dataset(datasetId);
    const sandbox = await this.sandboxManager.reset(user, dataset);
    return { schemaName: sandbox.schemaName };
  }

  async dataset(datasetId) {
    if (!Number.isSafeInteger(datasetId) || datasetId <= 0) {
      throw datasetNotFound();
    }
    const dataset = await this.Dataset.findByPk(datasetId);
    if (!dataset) {
      throw datasetNotFound();
    }
    return dataset;
  }
}
