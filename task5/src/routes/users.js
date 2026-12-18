// Маршруты пользователей: CRUD, поиск, статистика, экспорт/импорт, soft delete.
const Router = require('@koa/router');
const c = require('../controllers/users');
const { validate } = require('../middleware/validation');
const { authMiddleware, requireRole } = require('../middleware/auth');
const schemas = require('../schemas/user');

const router = new Router({ prefix: '/api/users' });

const ownerOrAdmin = async (ctx, next) => {
  if (!ctx.user || (ctx.user.role !== 'admin' && ctx.user.userId !== ctx.params.id)) {
    ctx.status = 403;
    ctx.body = { error: 'Forbidden: admin or owner required', status: 403 };
    return;
  }
  await next();
};

/**
 * @swagger
 * /api/users:
 *   get:
 *     summary: Список пользователей с пагинацией, фильтрами и сортировкой
 *     tags: [Users]
 *     parameters:
 *       - { in: query, name: page, schema: { type: integer, default: 1 } }
 *       - { in: query, name: limit, schema: { type: integer, default: 10 } }
 *       - { in: query, name: sort, schema: { type: string, example: -age } }
 *       - { in: query, name: group_name, schema: { type: string } }
 *       - { in: query, name: course, schema: { type: integer } }
 *       - { in: query, name: age_min, schema: { type: integer } }
 *       - { in: query, name: age_max, schema: { type: integer } }
 *     responses:
 *       200:
 *         description: Список
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data: { type: array, items: { $ref: '#/components/schemas/User' } }
 *                 pagination: { type: object }
 *   post:
 *     summary: Создание пользователя
 *     tags: [Users]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/User' }
 *     responses:
 *       201: { description: Создан }
 *       400: { description: Ошибка валидации }
 */
router.get('/search', c.search);
router.get('/stats', c.stats);
router.get('/export', c.exportData);

router.get('/', validate(schemas.query, 'query'), c.list);
router.get('/:id', c.get);

router.post('/', authMiddleware, validate(schemas.create), c.create);
router.put('/:id', authMiddleware, ownerOrAdmin, validate(schemas.update), c.update);
router.delete('/:id', authMiddleware, ownerOrAdmin, c.remove);
router.post('/:id/restore', authMiddleware, requireRole('admin'), c.restore);
router.post('/import', authMiddleware, requireRole('admin'), c.importData);

module.exports = router;
