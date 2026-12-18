const logger = require('../services/logger');

const MYSQL_MAP = {
  ER_DUP_ENTRY: [409, 'Conflict', 'Запись с такими данными уже существует'],
  ER_NO_REFERENCED_ROW: [400, 'Bad Request', 'Связанная запись не найдена'],
  ER_NO_REFERENCED_ROW_2: [400, 'Bad Request', 'Связанная запись не найдена'],
  ER_BAD_NULL_ERROR: [400, 'Bad Request', 'Обязательное поле равно NULL'],
  ECONNREFUSED: [503, 'Service Unavailable', 'База данных недоступна'],
  PROTOCOL_CONNECTION_LOST: [503, 'Service Unavailable', 'Соединение с БД потеряно'],
  ETIMEDOUT: [503, 'Service Unavailable', 'Тайм-аут подключения к БД'],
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
    } else if (err.expose && err.status) {
      error = err.name; message = err.message; // ошибки koa (413, 400 при плохом JSON и т.д.)
    } else if (MYSQL_MAP[err.code]) {
      [status, error, message] = MYSQL_MAP[err.code];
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
