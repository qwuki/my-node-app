// Логирование HTTP-запросов (внешний middleware — видит итоговый статус).
const logger = require('../services/logger');

module.exports = async (ctx, next) => {
  const start = Date.now();
  try {
    await next();
  } finally {
    logger.info(`${ctx.method} ${ctx.url} -> ${ctx.status} (${Date.now() - start}ms)`);
  }
};
