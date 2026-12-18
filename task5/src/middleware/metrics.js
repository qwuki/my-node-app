// Сбор HTTP-метрик.
const metrics = require('../services/metrics');

module.exports = async (ctx, next) => {
  const start = Date.now();
  try {
    await next();
  } finally {
    metrics.recordHttp(ctx.method, ctx.routePath || ctx.path, ctx.status, Date.now() - start);
  }
};
