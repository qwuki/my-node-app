// Кэширование GET-запросов + инвалидация при изменении данных.
const cache = require('../services/cache');
const logger = require('../services/logger');

module.exports = async (ctx, next) => {
  if (ctx.method !== 'GET') {
    await next();
    if (ctx.status < 400) {
      const n = cache.invalidate();
      if (n) logger.info(`Кэш инвалидирован: ${n} записей`);
    }
    return;
  }
  const hit = cache.get(ctx.url);
  if (hit !== undefined) { ctx.body = hit; ctx.set('X-Cache', 'HIT'); return; }
  await next();
  if (ctx.status === 200) { cache.set(ctx.url, ctx.body); ctx.set('X-Cache', 'MISS'); }
};
