'use strict';
// ЛР №20, Задание 1: простой HTTP-сервер на чистом модуле http
const http = require('http');
const U = require('./lib/http-utils');

const PORT = 3000;

const server = http.createServer((req, res) => {
  // Лог после отправки ответа, когда уже известен статус: [2024-01-15 14:30:25] GET / 200
  res.on('finish', () => console.log(`[${U.timestamp()}] ${req.method} ${req.url} ${res.statusCode}`));

  if (req.method === 'GET' && req.url === '/') {
    return U.sendHtml(res, 200, U.htmlPage('ЛР №20',
      `<h1>=== Лабораторная работа №20 ===</h1>
       <p>Группа: ${U.GROUP}</p><p>Метод: ${req.method}</p><p>URL: ${U.escapeHtml(req.url)}</p>
       <p><a href="/about">/about</a></p>`));
  }
  if (req.method === 'GET' && req.url === '/about') {
    return U.sendHtml(res, 200, U.htmlPage('О студенте',
      `<h1>=== О студенте ===</h1><p>Группа: ${U.GROUP}</p><p>Студент: ${U.STUDENT}</p><p><a href="/">← На главную</a></p>`));
  }
  // Неизвестный путь -> 404 с HTML-страницей (URL экранируем, чтобы не допустить XSS)
  U.sendHtml(res, 404, U.htmlPage('404',
    `<h1>=== 404 Not Found ===</h1><p>Путь ${U.escapeHtml(req.url)} не найден</p><p><a href="/">На главную</a></p>`));
});

server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `Порт ${PORT} занят` : `Ошибка сервера: ${e.message}`);
  process.exit(1);
});
server.listen(PORT, () => console.log(`Сервер запущен на порту ${PORT}`));
