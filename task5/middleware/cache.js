const cache = require('../services/cache');

const SKIP = ['/api/cache', '/api/metrics'];

module.exports = async (ctx, next) => {
  if (SKIP.some((p) => ctx.path.startsWith(p))) return next();

  if (ctx.method === 'GET') {
    const hit = cache.get(ctx.url);
    if (hit !== undefined) {
      ctx.set('X-Cache', 'HIT');
      ctx.body = hit;
      return;
    }
    await next();
    if (ctx.status === 200) cache.set(ctx.url, ctx.body);
    ctx.set('X-Cache', 'MISS');
    return;
  }

  await next();
  // любые успешные изменения сбрасывают кэш
  if (ctx.status < 400) cache.clear();
};
