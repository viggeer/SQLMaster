export async function healthController(request, response) {
  try {
    await request.app.locals.sequelize.authenticate();
    response.json({ status: 'ok', database: 'ok' });
  } catch {
    response.status(503).json({
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message: 'База данных временно недоступна.'
      }
    });
  }
}
