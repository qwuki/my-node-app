// Joi-схемы валидации входных данных и query-параметров.
const Joi = require('joi');

const GROUP_RE = /^ББМО-\d{2}-\d{2}$/;

const create = Joi.object({
  name: Joi.string().min(2).max(100).required(),
  email: Joi.string().email().required(),
  group_name: Joi.string().pattern(GROUP_RE).required()
    .messages({ 'string.pattern.base': 'group_name должен быть в формате ББМО-XX-XX' }),
  age: Joi.number().integer().min(16).max(100),
  course: Joi.number().integer().min(1).max(4),
  password: Joi.string().min(6),
});

const update = Joi.object({
  name: Joi.string().min(2).max(100),
  email: Joi.string().email(),
  group_name: Joi.string().pattern(GROUP_RE)
    .messages({ 'string.pattern.base': 'group_name должен быть в формате ББМО-XX-XX' }),
  age: Joi.number().integer().min(16).max(100),
  course: Joi.number().integer().min(1).max(4),
  password: Joi.string().min(6),
}).min(1);

const query = Joi.object({
  page: Joi.number().integer().min(1).default(1).messages({ 'number.min': 'должно быть больше 0' }),
  limit: Joi.number().integer().min(1).max(100).default(10),
  sort: Joi.string().valid('name', '-name', 'age', '-age', 'created_at', '-created_at').default('created_at'),
  group_name: Joi.string().pattern(GROUP_RE),
  course: Joi.number().integer().min(1).max(4),
  age_min: Joi.number().integer().min(0),
  age_max: Joi.number().integer().min(0),
  search: Joi.string().allow(''),
}).unknown(true);

module.exports = { create, update, query, GROUP_RE };
