// Маршруты аутентификации (публичные).
const Router = require('@koa/router');
const Joi = require('joi');
const c = require('../controllers/auth');
const { validate } = require('../middleware/validation');

const router = new Router({ prefix: '/api/auth' });

const registerSchema = Joi.object({
  name: Joi.string().min(2).max(100).required(),
  email: Joi.string().email().required(),
  password: Joi.string().min(6).required(),
  group_name: Joi.string().pattern(/^ББМО-\d{2}-\d{2}$/),
});
const loginSchema = Joi.object({ email: Joi.string().email().required(), password: Joi.string().required() });
const tokenSchema = Joi.object({ refreshToken: Joi.string().required() });

router.post('/register', validate(registerSchema), c.register);
router.post('/login', validate(loginSchema), c.login);
router.post('/refresh', validate(tokenSchema), c.refresh);
router.post('/logout', validate(tokenSchema), c.logout);

module.exports = router;
