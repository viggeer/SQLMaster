export function createDatasetController(datasetService) {
  return {
    schema: async (request, response, next) => {
      try {
        const schema = await datasetService.schemaOf(Number(request.params.id), request.user);
        response.json({ dataset: schema });
      } catch (error) {
        next(error);
      }
    }
  };
}
