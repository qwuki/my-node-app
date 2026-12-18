// Централизованная обработка ошибок и маппинг ошибок в HTTP-статусы.
const logger = require('../services/logger');

const MONGO_MAP = {
  11000: [409, 'Conflict', 'Запись с такими данными уже существует'],
  MongoServerSelectionError: [503, 'Service Unavailable', 'База данных недоступна'],
  MongoNetworkError: [503, 'Service Unavailable', 'Соединение с БД потеряно'],
};

module.exports = async (ctx, next) => {
  try {
    await next();
  } catch (err) {
    let status = err.status || 500;
    let error = 'Internal Server Error';
    let message = 'Внутренняя ошибка сервера';

    if (err.name === 'ValidationError') {
      status = 400; error = 'Bad Request'; message = err.message;
    } else if (err.status && err.status < 500) {
      error = err.message; message = err.message;
    } else if (MONGO_MAP[err.code]) {
      [status, error, message] = MONGO_MAP[err.code];
    } else if (MONGO_MAP[err.name]) {
      [status, error, message] = MONGO_MAP[err.name];
    } else {
      logger.error(err.stack || err.message);
    }

    ctx.status = status;
    ctx.body = {
      error,
      code: err.code || err.name || 'ERROR',
      message,
      ...(err.transaction ? { transaction: err.transaction } : {}),
    };
  }
};
