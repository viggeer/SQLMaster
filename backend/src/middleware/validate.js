import { z } from 'zod';

import { ApiError } from './errors.js';

export function validateBody(schema) {
  return (request, response, next) => {
    const result = schema.safeParse(request.body);

    if (!result.success) {
      next(new ApiError(400, 'VALIDATION_ERROR', 'Некорректные данные запроса.'));
      return;
    }

    request.validatedBody = result.data;
    next();
  };
}

export { z };
