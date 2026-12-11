/**
 * Задание 2. REST API пользователей (CRUD)
 * Запуск: node task2.js
 * Эндпоинты: GET/POST /api/users, PUT/DELETE /api/users/:id
 */
const Koa = require('koa');
const Router = require('@koa/router');
const bodyParser = require('koa-bodyparser');

const app = new Koa();
const router = new Router({ prefix: '/api/users' });
const PORT = 3000;

// "База данных" в памяти
const users = [
  { id: 1, name: 'Иванов Иван', group: 'ББМО-01-23' },
  { id: 2, name: 'Петров Пётр', group: 'ББМО-01-23' },
];
let nextId = 3; // счётчик гарантирует уникальность ID даже после удалений

/** Проверка тела запроса: name и group — непустые строки */
function isValid(body) {
  return Boolean(
    body &&
      typeof body.name === 'string' && body.name.trim() !== '' &&
      typeof body.group === 'string' && body.group.trim() !== ''
  );
}

/** Поиск пользователя по ID из URL; бросает 404, если не найден */
function findUser(ctx) {
  const user = users.find((u) => u.id === Number(ctx.params.id));
  if (!user) ctx.throw(404, 'Пользователь не найден');
  return user;
}

// GET /api/users — список
router.get('/', (ctx) => {
  ctx.body = users;
});

// POST /api/users — создание
router.post('/', (ctx) => {
  const body = ctx.request.body;
  if (!isValid(body)) ctx.throw(400, 'Поля name и group обязательны');

  const user = { id: nextId++, name: body.name.trim(), group: body.group.trim() };
  users.push(user);
  ctx.status = 201;
  ctx.body = user;
});

// PUT /api/users/:id — обновление
router.put('/:id', (ctx) => {
  const user = findUser(ctx);                       // 404, если нет
  const body = ctx.request.body;
  if (!isValid(body)) ctx.throw(400, 'Поля name и group обязательны');

  user.name = body.name.trim();
  user.group = body.group.trim();
  ctx.body = user;
});

// DELETE /api/users/:id — удаление
router.delete('/:id', (ctx) => {
  const user = findUser(ctx);
  users.splice(users.indexOf(user), 1);
  ctx.body = { message: 'Пользователь успешно удалён' };
});

// Ошибки (ctx.throw) превращаем в JSON
app.use(async (ctx, next) => {
  try {
    await next();
  } catch (err) {
    ctx.status = err.status || 500;
    ctx.body = { error: err.status ? err.message : 'Внутренняя ошибка сервера', status: ctx.status };
  }
});
app.use(bodyParser()); // должен идти ДО роутера
app.use(router.routes());
app.use(router.allowedMethods());

app.listen(PORT, () => console.log(`🚀 Сервер запущен на http://localhost:${PORT}`));
