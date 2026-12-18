// Маршруты пользователей с Joi-валидацией.
const Router = require('@koa/router');
const c = require('../controllers/users');
const { validate } = require('../middleware/validation');
const schemas = require('../schemas/user');

const router = new Router({ prefix: '/api/users' });

router.get('/', c.list);
router.get('/:id', c.get);
router.post('/', validate(schemas.create), c.create);
router.put('/:id', validate(schemas.update), c.update);
router.delete('/:id', c.remove);

module.exports = router;
