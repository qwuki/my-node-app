/**
 * Задание 1. Простой HTTP-сервер на Express.js
 * Запуск: node task1.js  ->  http://localhost:3000
 * Маршруты: /, /about, /contacts
 */
const express = require('express');

const app = express();
const PORT = 3000;

// Данные студента (контакты замените на свои)
const STUDENT = {
  fullName: 'Лискович Егор Вадимович',
  group: 'ББМО-01-23',
  groupNumber: '478',
  email: 'student@example.com',
  telegram: '@your_telegram',
  github: 'https://github.com/your-login',
};

// Список маршрутов для главной страницы
const routes = [
  { path: '/', desc: 'Главная страница' },
  { path: '/about', desc: 'Информация о разработчике' },
  { path: '/contacts', desc: 'Контактная информация' },
];

/** Общий HTML-шаблон страницы */
function layout(title, content) {
  return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <title>${title}</title>
  <style>
    body { font-family: Arial, sans-serif; background: #f4f6f8; margin: 0; }
    nav { background: #2c3e50; padding: 12px 24px; }
    nav a { color: #fff; margin-right: 18px; text-decoration: none; }
    .card { max-width: 640px; margin: 40px auto; padding: 30px; background: #fff;
            border-radius: 10px; box-shadow: 0 2px 8px rgba(0,0,0,.1); }
    h1 { color: #2c3e50; }
  </style>
</head>
<body>
  <nav>${routes.map((r) => `<a href="${r.path}">${r.path}</a>`).join('')}</nav>
  <div class="card">${content}</div>
</body>
</html>`;
}

// GET / — главная
app.get('/', (req, res) => {
  const now = new Date().toLocaleString('ru-RU');
  res.send(layout('Лабораторная работа №16', `
    <h1>Лабораторная работа №16</h1>
    <p><b>Группа:</b> ${STUDENT.group}</p>
    <p><b>Дата и время:</b> ${now}</p>
    <p>Добро пожаловать на сервер, написанный на Express.js!</p>
    <h3>Доступные маршруты:</h3>
    <ul>${routes.map((r) => `<li><a href="${r.path}">${r.path}</a> — ${r.desc}</li>`).join('')}</ul>`));
});

// GET /about — о разработчике
app.get('/about', (req, res) => {
  res.send(layout('О разработчике', `
    <h1>О разработчике</h1>
    <p><b>ФИО:</b> ${STUDENT.fullName}</p>
    <p><b>Группа:</b> ${STUDENT.group} (${STUDENT.groupNumber})</p>
    <p><b>Дисциплина:</b> лабораторная работа №16, Express.js</p>`));
});

// GET /contacts — контакты
app.get('/contacts', (req, res) => {
  res.send(layout('Контакты', `
    <h1>Контакты</h1>
    <p><b>Email:</b> ${STUDENT.email}</p>
    <p><b>Telegram:</b> ${STUDENT.telegram}</p>
    <p><b>GitHub:</b> <a href="${STUDENT.github}">${STUDENT.github}</a></p>`));
});

// Любой другой адрес — 404
app.use((req, res) => {
  res.status(404).send(layout('404', '<h1>404</h1><p>Страница не найдена</p>'));
});

app.listen(PORT, () => console.log(`🚀 Сервер запущен на http://localhost:${PORT}`));
