// Логирование HTTP-запросов.
module.exports = async (ctx, next) => {
  const start = Date.now();
  await next();
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  console.log(`[${ts}] [HTTP] ${ctx.method} ${ctx.url} -> ${ctx.status} (${Date.now() - start}ms)`);
};
