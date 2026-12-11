/**
 * Задание 3. Middleware: логирование, обработка ошибок, авторизация
 * Запуск: node task3.js
 * Маршруты: /, /protected (нужен заголовок Authorization), /error
 *
 * Как и в ЛР 12/14, лог дополнительно пишется в файл logs.txt
 * асинхронно (fs.promises) с путём через модуль path.
 */
const fs = require('fs').promises;
const path = require('path');
const Koa = require('koa');
const Router = require('@koa/router');

const app = new Koa();
const router = new Router();
const PORT = 3000;
const LOG_FILE = path.join(__dirname, 'logs.txt');

/** Формат даты: 2024-01-15 14:30:25 */
function formatDate(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ` +
         `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

// 1. Логирование (самый внешний слой, чтобы измерять всё время обработки)
async function logger(ctx, next) {
  const start = Date.now();
  await next();                                   // выполняются все внутренние слои
  const ms = Date.now() - start;
  const line = `[${formatDate(new Date(start))}] ${ctx.method} ${ctx.path} - ${ms}ms`;
  console.log(line);
  try {
    await fs.appendFile(LOG_FILE, line + '\n', 'utf8');
  } catch (err) {
    console.error('Не удалось записать лог:', err.message);
  }
}

// 2. Обработка ошибок: ловит всё, что выброшено ниже по цепочке
async function errorHandler(ctx, next) {
  try {
    await next();
  } catch (err) {
    const status = err.status || 500;
    ctx.status = status;
    ctx.body = {
      error: status === 500 ? 'Внутренняя ошибка сервера' : err.message,
      status,
    };
    console.error('Ошибка:', err.message);
  }
}

// 3. Авторизация: подключается только на защищённые маршруты
async function auth(ctx, next) {
  if (!ctx.get('Authorization')) {
    ctx.throw(401, 'Требуется авторизация');
  }
  await next();
}

router.get('/', (ctx) => {
  ctx.body = { message: 'Главная страница' };
});

router.get('/protected', auth, (ctx) => {
  ctx.body = { message: 'Доступ разрешён' };
});

// Маршрут для проверки обработчика ошибок
router.get('/error', () => {
  throw new Error('Тестовая ошибка');
});

// Порядок важен: logger -> errorHandler -> router
app.use(logger);
app.use(errorHandler);
app.use(router.routes());
app.use(router.allowedMethods());

app.listen(PORT, () => console.log(`🚀 Сервер запущен на http://localhost:${PORT}`));
