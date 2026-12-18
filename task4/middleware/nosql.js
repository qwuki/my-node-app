// Защита от NoSQL-инъекций: запрещаем ключи $ и точки, проверяем типы.
function assertPlain(obj, path = '') {
  if (obj === null || typeof obj !== 'object') return;
  if (Array.isArray(obj)) { obj.forEach((v, i) => assertPlain(v, `${path}[${i}]`)); return; }
  for (const [k, v] of Object.entries(obj)) {
    if (k.startsWith('$') || k.includes('.')) {
      throw Object.assign(new Error(`Недопустимый ключ: ${path}${k}`), { status: 400 });
    }
    assertPlain(v, `${path}${k}.`);
  }
}

module.exports = async (ctx, next) => {
  assertPlain(ctx.request.body);
  assertPlain(ctx.query);
  await next();
};
