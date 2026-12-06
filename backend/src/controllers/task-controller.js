export function createTaskController(taskCheckService) {
  return {
    list: async (request, response, next) => {
      try {
        response.json({ tasks: await taskCheckService.list(request.user.id, request.query) });
      } catch (error) {
        next(error);
      }
    },
    task: async (request, response, next) => {
      try {
        response.json({ task: await taskCheckService.task(Number(request.params.id), request.user) });
      } catch (error) {
        next(error);
      }
    },
    run: async (request, response, next) => {
      try {
        response.json({ result: await taskCheckService.run(Number(request.params.id), request.validatedBody.sql) });
      } catch (error) {
        next(error);
      }
    },
    submit: async (request, response, next) => {
      try {
        response.json(await taskCheckService.submit(Number(request.params.id), request.user.id, request.validatedBody.sql));
      } catch (error) {
        next(error);
      }
    }
  };
}
