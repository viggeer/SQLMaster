import { ApiError } from '../middleware/errors.js';

function materialNotFound() {
  return new ApiError(404, 'MATERIAL_NOT_FOUND', 'Материал не найден.');
}

function datasetUnavailable() {
  return new ApiError(400, 'MATERIAL_DATASET_UNAVAILABLE', 'Для этого материала не выбран набор данных.');
}

function authenticationRequired() {
  return new ApiError(401, 'UNAUTHENTICATED', 'Требуется войти в систему.');
}

export class MaterialRunService {
  constructor({ TheoryMaterial, Dataset, sandboxManager, sqlGuard, sqlExecutor }) {
    this.TheoryMaterial = TheoryMaterial;
    this.Dataset = Dataset;
    this.sandboxManager = sandboxManager;
    this.sqlGuard = sqlGuard;
    this.sqlExecutor = sqlExecutor;
  }

  async run(materialId, user, sql) {
    const material = await this.material(materialId, user);
    const dataset = await this.dataset(material.datasetId);
    const context = this.contextFor(sql);

    if (context === 'readonly') {
      return this.sqlExecutor.run(sql, { context, schema: `ds_${dataset.code}` });
    }
    if (!user) {
      throw authenticationRequired();
    }

    const sandbox = await this.sandboxManager.ensure(user, dataset);
    return this.sqlExecutor.run(sql, {
      context,
      schema: sandbox.schemaName,
      userId: user.id
    });
  }

  contextFor(sql) {
    try {
      this.sqlGuard.validate(sql, 'readonly');
      return 'readonly';
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== 'SQL_NOT_ALLOWED') {
        throw error;
      }
      this.sqlGuard.validate(sql, 'sandbox');
      return 'sandbox';
    }
  }

  async material(materialId, user) {
    if (!Number.isSafeInteger(materialId) || materialId <= 0) {
      throw materialNotFound();
    }
    const where = { id: materialId, isPublished: true };
    if (!user) {
      where.isDemo = true;
    }
    const material = await this.TheoryMaterial.findOne({ where });
    if (!material) {
      throw materialNotFound();
    }
    return material;
  }

  async dataset(datasetId) {
    if (!Number.isSafeInteger(datasetId) || datasetId <= 0) {
      throw datasetUnavailable();
    }
    const dataset = await this.Dataset.findByPk(datasetId);
    if (!dataset) {
      throw datasetUnavailable();
    }
    return dataset;
  }
}
