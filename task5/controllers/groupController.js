const service = require('../services/groupService');

module.exports = {
  list: async (ctx) => { ctx.body = { data: await service.list(ctx.db) }; },
  create: async (ctx) => { ctx.status = 201; ctx.body = await service.create(ctx.db, ctx.request.body); },
  students: async (ctx) => { ctx.body = await service.students(ctx.db, ctx.params.id); },
};
