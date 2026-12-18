// Централизованная обработка ошибок.
module.exports = async (ctx, next) => {
  try {
    await next();
  } catch (err) {
    let status = err.status || 500;
    let error = 'Internal Server Error';
    if (err.code === 11000) { status = 409; error = 'Email already exists'; }
    else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') { status = 401; error = err.message; }
    else if (err.status && err.status < 500) error = err.message;
    else console.error(err.stack || err.message);
    ctx.status = status;
    ctx.body = { error, status };
  }
};
