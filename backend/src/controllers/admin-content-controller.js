export function createAdminContentController(contentService, datasetApplyService) {
  const list = (method, key) => async (request, response, next) => {
    try {
      response.json({ [key]: await contentService[method]() });
    } catch (error) {
      next(error);
    }
  };
  const create = (method, key) => async (request, response, next) => {
    try {
      response.status(201).json({ [key]: await contentService[method](request.validatedBody) });
    } catch (error) {
      next(error);
    }
  };
  const update = (method, key) => async (request, response, next) => {
    try {
      response.json({ [key]: await contentService[method](Number(request.params.id), request.validatedBody) });
    } catch (error) {
      next(error);
    }
  };
  const remove = (method) => async (request, response, next) => {
    try {
      await contentService[method](Number(request.params.id));
      response.status(204).end();
    } catch (error) {
      next(error);
    }
  };

  return {
    listTopics: list('listTopics', 'topics'),
    createTopic: create('createTopic', 'topic'),
    updateTopic: update('updateTopic', 'topic'),
    deleteTopic: remove('deleteTopic'),
    listMaterials: list('listMaterials', 'materials'),
    createMaterial: create('createMaterial', 'material'),
    updateMaterial: update('updateMaterial', 'material'),
    deleteMaterial: remove('deleteMaterial'),
    listTasks: list('listTasks', 'tasks'),
    createTask: create('createTask', 'task'),
    updateTask: update('updateTask', 'task'),
    deleteTask: remove('deleteTask'),
    listDatasets: list('listDatasets', 'datasets'),
    createDataset: create('createDataset', 'dataset'),
    updateDataset: update('updateDataset', 'dataset'),
    deleteDataset: remove('deleteDataset'),
    applyDataset: async (request, response, next) => {
      try {
        response.json(await datasetApplyService.apply(Number(request.params.id)));
      } catch (error) {
        next(error);
      }
    }
  };
}
