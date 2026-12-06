export function createContentController(contentService) {
  return {
    listTopics: async (request, response, next) => {
      try {
        response.json({ topics: await contentService.listTopics() });
      } catch (error) {
        next(error);
      }
    },
    topic: async (request, response, next) => {
      try {
        response.json({ topic: await contentService.topic(Number(request.params.id)) });
      } catch (error) {
        next(error);
      }
    },
    demoMaterials: async (request, response, next) => {
      try {
        response.json({ materials: await contentService.demoMaterials() });
      } catch (error) {
        next(error);
      }
    },
    material: async (request, response, next) => {
      try {
        response.json({ material: await contentService.material(Number(request.params.id), request.user) });
      } catch (error) {
        next(error);
      }
    },
    search: async (request, response, next) => {
      try {
        response.json({ materials: await contentService.search(request.query.q ?? '', request.user) });
      } catch (error) {
        next(error);
      }
    },
    run: async (request, response, next) => {
      try {
        response.json({ result: await contentService.run(Number(request.params.id), request.user, request.validatedBody.sql) });
      } catch (error) {
        next(error);
      }
    }
  };
}
