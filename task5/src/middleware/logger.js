// Логирование HTTP-запросов в JSON.
const logger = require('../services/logger');

module.exports = async (ctx, next) => {
  const start = Date.now();
  try {
    await next();
  } finally {
    logger.http(ctx.method, ctx.path, ctx.status, Date.now() - start);
  }
};
