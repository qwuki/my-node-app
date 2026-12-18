// Контроллеры: HTTP-слой.
const service = require('../services/userService');

module.exports = {
  list: async (ctx) => { ctx.body = await service.list(ctx.db, ctx.validatedQuery); },
  get: async (ctx) => { ctx.body = { data: await service.get(ctx.db, ctx.params.id) }; },
  create: async (ctx) => { ctx.status = 201; ctx.body = { data: await service.create(ctx.db, ctx.request.body) }; },
  update: async (ctx) => { ctx.body = { data: await service.update(ctx.db, ctx.params.id, ctx.request.body) }; },
  remove: async (ctx) => { await service.remove(ctx.db, ctx.params.id); ctx.status = 204; },
  restore: async (ctx) => { ctx.body = { data: await service.restore(ctx.db, ctx.params.id) }; },
  search: async (ctx) => { const data = await service.search(ctx.db, ctx.query.q); ctx.body = { found: data.length, data }; },
  stats: async (ctx) => { ctx.body = await service.stats(ctx.db); },
  exportData: async (ctx) => {
    const format = ctx.query.format === 'csv' ? 'csv' : 'json';
    const data = await service.exportData(ctx.db, format);
    if (format === 'csv') {
      ctx.type = 'text/csv; charset=utf-8';
      ctx.set('Content-Disposition', 'attachment; filename="users.csv"');
      ctx.body = data;
    } else {
      ctx.set('Content-Disposition', 'attachment; filename="users.json"');
      ctx.body = { data };
    }
  },
  importData: async (ctx) => { ctx.body = await service.importData(ctx.db, ctx.request.body); },
};
