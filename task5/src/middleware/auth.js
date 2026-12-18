// JWT-аутентификация и авторизация по ролям.
const jwt = require('jsonwebtoken');
const config = require('../../../config');

const authMiddleware = async (ctx, next) => {
  const header = ctx.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    ctx.status = 401;
    ctx.body = { error: 'Unauthorized', status: 401 };
    return;
  }
  try {
    // Внедрение ctx.user из токена
    ctx.user = jwt.verify(header.slice(7), config.jwtSecret, { algorithms: ['HS256'] });
  } catch (e) {
    ctx.status = 401;
    ctx.body = {
      error: e.name === 'TokenExpiredError' ? 'Token expired: refresh required' : 'Invalid token',
      status: 401,
    };
    return;
  }
  await next();
};

const requireRole = (role) => async (ctx, next) => {
  if (!ctx.user || ctx.user.role !== role) {
    ctx.status = 403;
    ctx.body = { error: `Forbidden: ${role} role required`, status: 403 };
    return;
  }
  await next();
};

module.exports = { authMiddleware, requireRole };
