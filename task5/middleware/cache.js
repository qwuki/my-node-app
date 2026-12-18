// HTTP-кэш: GET-ответы кэшируются, мутации инвалидируют кэш.
const cache = require('../services/cache');
const logger = require('../services/logger');

module.exports = async (ctx, next) => {
  if (ctx.method !== 'GET') {
    await next();
    if (ctx.status < 400) {
      const n = cache.invalidate();
      if (n) logger.info(`Кэш инвалидирован: удалено ${n} записей`);
    }
    return;
  }

  const key = ctx.url;
  const hit = cache.get(key);
  if (hit !== undefined) {
    ctx.body = hit;
    ctx.set('X-Cache', 'HIT');
    return;
  }

  await next();
  if (ctx.status === 200) {
    cache.set(key, ctx.body);
    ctx.set('X-Cache', 'MISS');
  }
};
