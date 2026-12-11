export function createAdminController(adminService) {
  return {
    listUsers: async (request, response, next) => {
      try {
        response.json(await adminService.listUsers(request.query));
      } catch (error) {
        next(error);
      }
    },
    setBlocked: async (request, response, next) => {
      try {
        response.json({ user: await adminService.setBlocked(Number(request.params.id), request.validatedBody.isBlocked, request.user.id) });
      } catch (error) {
        next(error);
      }
    },
    stats: async (request, response, next) => {
      try {
        response.json({ stats: await adminService.stats() });
      } catch (error) {
        next(error);
      }
    }
  };
}
