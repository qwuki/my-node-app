/**
 * Задание 1. Простой HTTP-сервер на Koa.js
 * Запуск: node task1.js  ->  http://localhost:3000
 */
const Koa = require('koa');

const app = new Koa();
const PORT = 3000;

// !!! Впишите своё ФИО
const STUDENT_NAME = 'Лискович Егор Вадимович';
const GROUP = '478';

// Единственный middleware: отдаёт HTML на корневой адрес
app.use(async (ctx) => {
  if (ctx.path !== '/') {
    ctx.status = 404;
    ctx.body = 'Страница не найдена';
    return;
  }

  // Текущая дата и время в российском формате
  const now = new Date().toLocaleString('ru-RU');

  ctx.type = 'html'; // Content-Type: text/html
  ctx.body = `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <title>Лабораторная работа №15</title>
  <style>
    body { font-family: Arial, sans-serif; background: #f4f6f8; }
    .card { max-width: 600px; margin: 50px auto; padding: 30px; background: #fff;
            border-radius: 10px; box-shadow: 0 2px 8px rgba(0,0,0,.1); }
    h1 { color: #2c3e50; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Лабораторная работа №15</h1>
    <p><b>Студент:</b> ${STUDENT_NAME}</p>
    <p><b>Группа:</b> ${GROUP}</p>
    <p><b>Дата и время:</b> ${now}</p>
    <p>Добро пожаловать на сервер, написанный на Koa.js!</p>
  </div>
</body>
</html>`;
});

app.listen(PORT, () => {
  console.log(`🚀 Сервер запущен на http://localhost:${PORT}`);
});
