// Контроллеры аутентификации.
const auth = require('../services/authService');

module.exports = {
  register: async (ctx) => { ctx.status = 201; ctx.body = await auth.register(ctx.db, ctx.request.body); },
  login: async (ctx) => { ctx.body = await auth.login(ctx.db, ctx.request.body.email, ctx.request.body.password); },
  refresh: async (ctx) => { ctx.body = await auth.refresh(ctx.db, ctx.request.body.refreshToken); },
  logout: async (ctx) => { ctx.body = await auth.logout(ctx.db, ctx.request.body.refreshToken); },
};
