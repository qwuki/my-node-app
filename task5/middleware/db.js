// Кладём обёртку над пулом в ctx.db. Соединения берутся/освобождаются внутри db.query / db.transaction.
module.exports = (db) => async (ctx, next) => {
  ctx.db = db;
  await next();
};
