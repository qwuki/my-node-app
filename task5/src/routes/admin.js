// Админские маршруты: только роль admin.
const Router = require('@koa/router');
const { authMiddleware, requireRole } = require('../middleware/auth');
const User = require('../models/user');

const router = new Router({ prefix: '/api/admin' });

router.get('/users', authMiddleware, requireRole('admin'), async (ctx) => {
  ctx.body = { data: await User.findAll(ctx.db, { page: 1, limit: 100, sort: 'created_at' }) };
});

module.exports = router;
