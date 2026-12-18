// Внедрение клиента БД в ctx.db.
module.exports = (db) => async (ctx, next) => {
  ctx.db = db;
  await next();
};
