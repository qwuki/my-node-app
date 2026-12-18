const Koa = require('koa');
const bodyParser = require('koa-bodyparser');
const config = require('./config');
const logger = require('./services/logger');
const { createPool, createDb } = require('./config/db');
const { migrateUp } = require('./migrate');
const mysql = require('mysql2/promise');

const errorHandler = require('./middleware/errorHandler');
const requestLogger = require('./middleware/logger');
const dbMiddleware = require('./middleware/db');
const cacheMiddleware = require('./middleware/cache');
const router = require('./routes');

async function main() {
  // миграции отдельным соединением (до старта сервера)
  const conn = await mysql.createConnection(config.db);
  let applied;
  try { applied = await migrateUp(conn); } finally { await conn.end(); }

  const pool = createPool();
  const db = createDb(pool);
  logger.info(`Пул MySQL создан (лимит: ${config.db.connectionLimit})`);
  logger.info(`Миграции применены: ${applied}`);

  const app = new Koa();
  app.use(requestLogger);                                  // 1. лог HTTP (внешний, видит итоговый статус)
  app.use(errorHandler);                                   // 2. ловит всё
  app.use(dbMiddleware(db));                               // 3. ctx.db на раннем этапе
  app.use(bodyParser({ jsonLimit: config.bodyLimit, enableTypes: ['json'] })); // ограничение тела
  app.use(cacheMiddleware);                                // 4. кэш GET / инвалидация
  app.use(router.routes()).use(router.allowedMethods());

  const server = app.listen(config.port, () => {
    logger.info(`Koa-сервер запущен на порту ${config.port}`);
    logger.info(`Группа: ${config.group}`);
  });

  const shutdown = async () => {
    server.close();
    await pool.end();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((e) => {
  logger.error(`Не удалось запустить сервис: [${e.code}] ${e.message}`);
  process.exit(1);
});
