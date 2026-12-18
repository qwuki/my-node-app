// Внедрение базы данных в ctx.db на раннем этапе.
module.exports = (db) => async (ctx, next) => {
  ctx.db = db;
  await next();
};
