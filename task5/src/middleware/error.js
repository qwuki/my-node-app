// Централизованная обработка ошибок (структурированный JSON-ответ).
const logger = require('../services/logger');

module.exports = async (ctx, next) => {
  try {
    await next();
  } catch (err) {
    let status = err.status || 500;
    let error = 'Internal Server Error';
    if (err.code === 11000) { status = 409; error = 'Email already exists'; }
    else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') { status = 401; error = err.message; }
    else if (err.status && err.status < 500) error = err.message;
    else logger.error('Unhandled error', { error: err.message, stack: err.stack });
    ctx.status = status;
    ctx.body = { error, status };
  }
};
