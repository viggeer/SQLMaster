export function createProgressController(progressService) {
  return {
    summary: async (request, response, next) => {
      try {
        response.json({ progress: await progressService.summary(request.user.id) });
      } catch (error) {
        next(error);
      }
    },
    history: async (request, response, next) => {
      try {
        response.json(await progressService.history(request.user.id, request.query));
      } catch (error) {
        next(error);
      }
    },
    submission: async (request, response, next) => {
      try {
        response.json({ submission: await progressService.submission(Number(request.params.id), request.user.id) });
      } catch (error) {
        next(error);
      }
    }
  };
}
