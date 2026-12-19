// Админские маршруты: только роль admin.
const Router = require('@koa/router');
const { authMiddleware, requireRole } = require('../middleware/auth');
const User = require('../models/user');

const router = new Router({ prefix: '/api/admin' });

router.get('/users', authMiddleware, requireRole('admin'), async (ctx) => {
  const { data } = await User.findAll(ctx.db, { page: 1, limit: 100, sort: 'created_at' });
  ctx.body = { data: data.map(({ password, refreshTokenHash, ...u }) => u) };
});

module.exports = router;
