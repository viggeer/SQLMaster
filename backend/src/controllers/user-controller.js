export function createUserController(userService) {
  return {
    profile: async (request, response, next) => {
      try {
        response.json({ user: await userService.profile(request.user.id) });
      } catch (error) {
        next(error);
      }
    },
    updateProfile: async (request, response, next) => {
      try {
        response.json({ user: await userService.updateProfile(request.user.id, request.validatedBody) });
      } catch (error) {
        next(error);
      }
    },
    changePassword: async (request, response, next) => {
      try {
        await userService.changePassword(request.user.id, request.validatedBody);
        response.status(204).end();
      } catch (error) {
        next(error);
      }
    }
  };
}
