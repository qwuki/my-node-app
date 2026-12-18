// Контроллеры: HTTP-слой.
const service = require('../services/userService');

module.exports = {
  list: async (ctx) => { ctx.body = await service.list(ctx.db, ctx.validatedQuery); },
  get: async (ctx) => { ctx.body = { data: await service.get(ctx.db, ctx.params.id) }; },
  create: async (ctx) => { ctx.status = 201; ctx.body = { data: await service.create(ctx.db, ctx.request.body) }; },
  update: async (ctx) => { ctx.body = { data: await service.update(ctx.db, ctx.params.id, ctx.request.body) }; },
  remove: async (ctx) => { await service.remove(ctx.db, ctx.params.id); ctx.status = 204; },
  search: async (ctx) => {
    const data = await service.search(ctx.db, ctx.query.q);
    ctx.body = { found: data.length, data };
  },
  stats: async (ctx) => { ctx.body = await service.stats(ctx.db); },
  exportCsv: async (ctx) => {
    ctx.type = 'text/csv; charset=utf-8';
    ctx.set('Content-Disposition', 'attachment; filename="users.csv"');
    ctx.body = await service.exportCsv(ctx.db);
  },
};
