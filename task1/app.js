// ЛР24, задание 1: простой REST API на Koa.js + MongoDB.
const Koa = require('koa');
const bodyParser = require('koa-bodyparser');
const config = require('../config');
const { connect } = require('./db');
const errorHandler = require('./middleware/error');
const dbMiddleware = require('./middleware/db');
const users = require('./routes/users');
const User = require('./models/user');

(async () => {
  const db = await connect();
  await User.ensureIndexes(db);
  console.log('[INFO] MongoDB подключена');
  console.log('[INFO] Индекс users.email (unique) создан');

  const app = new Koa();
  app.use(async (ctx, next) => { ctx.set('X-Group', encodeURIComponent(config.group)); await next(); }); // HTTP-заголовки только ASCII
  app.use(errorHandler);
  app.use(dbMiddleware(db));
  app.use(bodyParser());
  app.use(users.routes()).use(users.allowedMethods());

  app.listen(config.port, () => {
    console.log(`[INFO] Koa-сервер на порту ${config.port}`);
    console.log(`[INFO] Группа: ${config.group}`);
  });
})().catch((e) => { console.error('[ERROR]', e.message); process.exit(1); });
