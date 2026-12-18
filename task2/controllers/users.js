// Контроллеры: валидация (Joi в middleware), вызов сервисов, формирование ответа.
const service = require('../services/userService');

module.exports = {
  list: async (ctx) => { ctx.body = { data: await service.list(ctx.db) }; },
  get: async (ctx) => { ctx.body = { data: await service.get(ctx.db, ctx.params.id) }; },
  create: async (ctx) => { ctx.status = 201; ctx.body = { data: await service.create(ctx.db, ctx.request.body) }; },
  update: async (ctx) => { ctx.body = { data: await service.update(ctx.db, ctx.params.id, ctx.request.body) }; },
  remove: async (ctx) => { await service.remove(ctx.db, ctx.params.id); ctx.status = 204; },
};
