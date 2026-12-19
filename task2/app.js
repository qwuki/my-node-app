// ЛР24, задание 2: MVC-архитектура (модели, сервисы, контроллеры, middleware).
const Koa = require('koa');
const bodyParser = require('koa-bodyparser');
const config = require('../config');
const { connect } = require('./db');
const errorHandler = require('./middleware/error');
const logger = require('./middleware/logger');
const dbMiddleware = require('./middleware/db');
const users = require('./routes/users');
const User = require('./models/user');

(async () => {
  const db = await connect();
  await User.ensureIndexes(db);
  console.log('[INFO] MongoDB подключена (индекс users.email unique)');

  const app = new Koa();
  app.use(async (ctx, next) => { ctx.set('X-Group', encodeURIComponent(config.group)); await next(); }); // HTTP-заголовки только ASCII
  app.use(logger);
  app.use(errorHandler);
  app.use(dbMiddleware(db));
  app.use(bodyParser());
  app.use(users.routes()).use(users.allowedMethods());

  app.listen(config.port, () => {
    console.log(`[INFO] Koa-сервер на порту ${config.port}`);
    console.log(`[INFO] Группа: ${config.group}`);
  });
})().catch((e) => { console.error('[ERROR]', e.message); process.exit(1); });
