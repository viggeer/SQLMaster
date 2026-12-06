export function createSandboxController(sandboxService) {
  return {
    list: async (request, response, next) => {
      try {
        response.json({ datasets: await sandboxService.list() });
      } catch (error) {
        next(error);
      }
    },
    run: async (request, response, next) => {
      try {
        response.json({ result: await sandboxService.run(Number(request.params.datasetId), request.user, request.validatedBody.sql) });
      } catch (error) {
        next(error);
      }
    },
    reset: async (request, response, next) => {
      try {
        response.json({ sandbox: await sandboxService.reset(Number(request.params.datasetId), request.user) });
      } catch (error) {
        next(error);
      }
    }
  };
}
