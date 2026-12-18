// Маршруты пользователей: чтение публичное, изменения защищены JWT.
const Router = require('@koa/router');
const c = require('../controllers/users');
const { validate } = require('../middleware/validation');
const { authMiddleware } = require('../middleware/auth');
const schemas = require('../schemas/user');

const router = new Router({ prefix: '/api/users' });

// только admin или владелец записи
const ownerOrAdmin = async (ctx, next) => {
  if (!ctx.user || (ctx.user.role !== 'admin' && ctx.user.userId !== ctx.params.id)) {
    ctx.status = 403;
    ctx.body = { error: 'Forbidden: admin or owner required', status: 403 };
    return;
  }
  await next();
};

// статические пути ДО /:id
router.get('/search', c.search);
router.get('/stats', c.stats);
router.get('/export', c.exportCsv);

router.get('/', validate(schemas.query, 'query'), c.list);   // публичный
router.get('/:id', c.get);                                    // публичный

router.post('/', authMiddleware, validate(schemas.create), c.create);
router.put('/:id', authMiddleware, ownerOrAdmin, validate(schemas.update), c.update);
router.delete('/:id', authMiddleware, ownerOrAdmin, c.remove);

module.exports = router;
