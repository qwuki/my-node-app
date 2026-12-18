// ЛР23, задание 5: микросервис StudentDAO + Koa REST API + WebSocket + Change Streams.
const Koa = require('koa');
const bodyParser = require('koa-bodyparser');

const config = require('./config');
const logger = require('./services/logger');
const dbConn = require('./config/db');
const { ensureCollection } = require('./models/student');
const { startChangeStream } = require('./streams/changeStream');
const { startWs, broadcast, stopWs } = require('./ws');

const errorHandler = require('./middleware/error');
const requestLogger = require('./middleware/logger');
const dbMiddleware = require('./middleware/db');
const cacheMiddleware = require('./middleware/cache');
const router = require('./routes');

async function main() {
  const db = await dbConn.connect();
  await ensureCollection(db);
  logger.info(`MongoDB подключена: ${config.dbName}`);
  logger.info('Индексы созданы: group_name_1, name_text, email_1');

  startWs();
  const stream = startChangeStream(db, broadcast);
  logger.info('Change Stream запущен');

  const app = new Koa();
  app.use(requestLogger);                                   // 1. лог HTTP (внешний)
  app.use(errorHandler);                                    // 2. обработка ошибок
  app.use(dbMiddleware(db));                                 // 3. ctx.db на раннем этапе
  app.use(bodyParser({ jsonLimit: config.bodyLimit }));      // 4. ограничение тела
  app.use(cacheMiddleware);                                  // 5. кэш GET / инвалидация
  app.use(router.routes()).use(router.allowedMethods());

  const server = app.listen(config.port, () => {
    logger.info(`Koa-сервер на порту ${config.port}`);
    logger.info(`Группа: ${config.group}`);
  });

  const shutdown = async () => {
    logger.info('Остановка сервиса...');
    server.close();
    await stream.close();
    await stopWs();
    await dbConn.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((e) => {
  logger.error(`Не удалось запустить сервис: [${e.code || e.name}] ${e.message}`);
  process.exit(1);
});
