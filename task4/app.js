// ЛР24, задание 4: аутентификация JWT, роли, безопасность.
const Koa = require('koa');
const bodyParser = require('koa-bodyparser');
const helmet = require('koa-helmet');
const cors = require('@koa/cors');
const ratelimit = require('koa-ratelimit');
const config = require('../config');
const { connect } = require('./db');
const errorHandler = require('./middleware/error');
const logger = require('./middleware/logger');
const dbMiddleware = require('./middleware/db');
const nosqlGuard = require('./middleware/nosql');
const users = require('./routes/users');
const auth = require('./routes/auth');
const admin = require('./routes/admin');
const User = require('./models/user');

const ALLOWED_ORIGINS = ['http://localhost:3000', 'http://localhost:5173'];

(async () => {
  const db = await connect();
  await User.ensureIndexes(db);
  console.log('[INFO] MongoDB подключена (индексы email unique, text)');

  const app = new Koa();
  app.use(async (ctx, next) => { ctx.set('X-Group', encodeURIComponent(config.group)); await next(); }); // HTTP-заголовки только ASCII
  app.use(helmet());                                       // заголовки безопасности
  app.use(cors({ origin: (ctx) => (ALLOWED_ORIGINS.includes(ctx.get('Origin')) ? ctx.get('Origin') : '') })); // белый список
  app.use(ratelimit({                                       // 100 запросов/мин на IP
    driver: 'memory', db: new Map(), duration: 60000, max: 100,
    errorMessage: 'Too many requests', id: (ctx) => ctx.ip,
  }));
  app.use(logger);
  app.use(errorHandler);
  app.use(dbMiddleware(db));
  app.use(bodyParser());
  app.use(nosqlGuard);                                     // защита от NoSQL-инъекций
  app.use(users.routes()).use(users.allowedMethods());
  app.use(auth.routes()).use(auth.allowedMethods());
  app.use(admin.routes()).use(admin.allowedMethods());

  app.listen(config.port, () => {
    console.log(`[INFO] Koa-сервер на порту ${config.port}`);
    console.log(`[INFO] Группа: ${config.group}`);
  });
})().catch((e) => { console.error('[ERROR]', e.message); process.exit(1); });
