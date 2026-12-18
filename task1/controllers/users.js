// Контроллеры пользователей (HTTP-слой).
const User = require('../models/user');

const notFound = () => Object.assign(new Error('User not found'), { status: 404 });

module.exports = {
  list: async (ctx) => {
    ctx.body = { data: await User.findAll(ctx.db) };
  },

  get: async (ctx) => {
    const user = await User.findById(ctx.db, ctx.params.id);
    if (!user) throw notFound();
    ctx.body = { data: user };
  },

  create: async (ctx) => {
    const errors = User.validate(ctx.request.body);
    if (errors.length) { ctx.status = 400; ctx.body = { error: 'Validation failed', details: errors }; return; }
    if (await User.findByEmail(ctx.db, ctx.request.body.email)) {
      ctx.status = 409; ctx.body = { error: 'Email already exists' }; return;
    }
    const r = await User.create(ctx.db, ctx.request.body);
    ctx.status = 201;
    ctx.body = { data: { _id: r.insertedId, ...ctx.request.body } };
  },

  update: async (ctx) => {
    const errors = User.validate(ctx.request.body, { partial: true });
    if (errors.length) { ctx.status = 400; ctx.body = { error: 'Validation failed', details: errors }; return; }
    if (!User.toObjectId(ctx.params.id)) { ctx.status = 400; ctx.body = { error: 'Invalid id' }; return; }
    if (ctx.request.body.email) {
      const same = await User.findByEmail(ctx.db, ctx.request.body.email);
      if (same && String(same._id) !== ctx.params.id) { ctx.status = 409; ctx.body = { error: 'Email already exists' }; return; }
    }
    const r = await User.update(ctx.db, ctx.params.id, ctx.request.body);
    if (!r) throw notFound();
    ctx.body = { data: r };
  },

  remove: async (ctx) => {
    if (!User.toObjectId(ctx.params.id)) { ctx.status = 400; ctx.body = { error: 'Invalid id' }; return; }
    const r = await User.delete(ctx.db, ctx.params.id);
    if (!r.deletedCount) throw notFound();
    ctx.status = 204;
  },
};
