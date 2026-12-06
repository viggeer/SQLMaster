export function createAuthController(authService) {
  return {
    register: async (request, response, next) => {
      try {
        const { user, token } = await authService.register(request.validatedBody);
        authService.setSessionCookie(response, token);
        response.status(201).json({ user });
      } catch (error) {
        next(error);
      }
    },
    login: async (request, response, next) => {
      try {
        const { user, token } = await authService.login(request.validatedBody);
        authService.setSessionCookie(response, token);
        response.json({ user });
      } catch (error) {
        next(error);
      }
    },
    logout: (request, response) => {
      authService.logout(response);
      response.status(204).end();
    }
  };
}
