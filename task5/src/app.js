// ЛР24, задание 5: production-ready REST API (Swagger, метрики, WebSocket, soft delete).
const Koa = require('koa');
const bodyParser = require('koa-bodyparser');
const helmet = require('koa-helmet');
const cors = require('@koa/cors');
const ratelimit = require('koa-ratelimit');

const config = require('../../config');
const { connect } = require('./db');
const logger = require('./services/logger');
const errorHandler = require('./middleware/error');
const httpLogger = require('./middleware/logger');
const dbMiddleware = require('./middleware/db');
const nosqlGuard = require('./middleware/nosql');
const cacheMiddleware = require('./middleware/cache');
const metricsMiddleware = require('./middleware/metrics');
const swagger = require('./middleware/swagger');

const users = require('./routes/users');
const auth = require('./routes/auth');
const admin = require('./routes/admin');
const system = require('./routes/system');
const User = require('./models/user');
const { startWs, stopWs } = require('./ws');

// Фабрика приложения (используется и в тестах).
function createApp(db) {
  const app = new Koa();
  app.use(async (ctx, next) => { ctx.set('X-Group', encodeURIComponent(config.group)); await next(); }); // HTTP-заголовки только ASCII
  app.use(httpLogger);                                       // 1. лог (внешний, видит статус)
  app.use(errorHandler);                                     // 2. централизованные ошибки
  app.use(metricsMiddleware);                                // 3. метрики
  app.use(helmet());                                        // 4. безопасность
  app.use(cors({ origin: (ctx) => (config.corsOrigins.includes(ctx.get('Origin')) ? ctx.get('Origin') : '') }));
  app.use(ratelimit({                                       // 5. 100 запросов/мин на IP
    driver: 'memory', db: new Map(), duration: 60000, max: 100,
    errorMessage: 'Too many requests', id: (ctx) => ctx.ip,
  }));
  app.use(dbMiddleware(db));                                // 6. ctx.db
  app.use(bodyParser({ jsonLimit: '1mb' }));                 // 7. ограничение тела
  app.use(nosqlGuard);                                      // 8. защита от NoSQL-инъекций
  app.use(cacheMiddleware);                                 // 9. кэш GET + инвалидация
  app.use(swagger);                                         // 10. Swagger UI (локальные ассеты)
  app.use(system.routes()).use(system.allowedMethods());
  app.use(users.routes()).use(users.allowedMethods());
  app.use(auth.routes()).use(auth.allowedMethods());
  app.use(admin.routes()).use(admin.allowedMethods());
  return app;
}

async function main() {
  const db = await connect();
  await User.ensureIndexes(db);
  logger.info('MongoDB подключена', { db: config.dbName });
  logger.info('Индексы созданы: email_1, name_text_email_text, deleted_at_1');

  startWs();

  const app = createApp(db);
  const server = app.listen(config.port, () => {
    logger.info('Koa-сервер запущен', { port: config.port });
    logger.info(`Swagger: http://localhost:${config.port}/api-docs`);
    logger.info(`Metrics: http://localhost:${config.port}/metrics`);
    logger.info(`Health:  http://localhost:${config.port}/health`);
  });

  const shutdown = async () => {
    logger.info('Остановка сервиса...');
    server.close();
    await stopWs();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (require.main === module) {
  main().catch((e) => { logger.error('Не удалось запустить сервис', { error: e.message }); process.exit(1); });
}

module.exports = { createApp, main };
