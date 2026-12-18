// Контроллеры студентов: только HTTP-слой, вся логика в сервисе.
const service = require('../services/studentService');

module.exports = {
  list: async (ctx) => { ctx.body = await service.list(ctx.db, ctx.query); },
  get: async (ctx) => { ctx.body = await service.get(ctx.db, ctx.params.id); },
  create: async (ctx) => { ctx.status = 201; ctx.body = await service.create(ctx.db, ctx.request.body); },
  update: async (ctx) => { ctx.body = await service.update(ctx.db, ctx.params.id, ctx.request.body); },
  remove: async (ctx) => { await service.remove(ctx.db, ctx.params.id); ctx.status = 204; },
  batch: async (ctx) => { ctx.status = 201; ctx.body = await service.batch(ctx.db, ctx.request.body); },
  search: async (ctx) => { ctx.body = await service.search(ctx.db, ctx.query.q); },
  stats: async (ctx) => { ctx.body = await service.stats(ctx.db); },
};
