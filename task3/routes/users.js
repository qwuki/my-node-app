// Маршруты пользователей: пагинация, фильтры, сортировка, поиск, статистика, экспорт.
const Router = require('@koa/router');
const c = require('../controllers/users');
const { validate } = require('../middleware/validation');
const schemas = require('../schemas/user');

const router = new Router({ prefix: '/api/users' });

// статические пути ДО /:id
router.get('/search', c.search);
router.get('/stats', c.stats);
router.get('/export', c.exportCsv);

router.get('/', validate(schemas.query, 'query'), c.list);
router.get('/:id', c.get);
router.post('/', validate(schemas.create), c.create);
router.put('/:id', validate(schemas.update), c.update);
router.delete('/:id', c.remove);

module.exports = router;
