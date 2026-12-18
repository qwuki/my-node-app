// Middleware валидации через Joi.
const validate = (schema, source = 'body') => async (ctx, next) => {
  const raw = source === 'query' ? ctx.query : ctx.request.body;
  const { value, error } = schema.validate(raw, { abortEarly: false, stripUnknown: true, convert: true });
  if (error) {
    ctx.status = 400;
    ctx.body = {
      error: 'Validation failed',
      details: error.details.map((d) => ({ field: d.path.join('.'), message: d.message })),
    };
    return;
  }
  if (source === 'query') ctx.validatedQuery = value;
  else ctx.request.body = value;
  await next();
};

module.exports = { validate };
