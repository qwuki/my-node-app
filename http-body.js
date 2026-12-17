'use strict';
// ЛР №20, Задание 3: чтение тела запроса (POST-данные), ограничение размера
const http = require('http');
const U = require('./lib/http-utils');

const PORT = 3000;

function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const ct = U.contentTypeOf(req);

  if (req.method === 'GET' && url.pathname === '/') {
    return U.sendText(res, 200, `Эхо-сервер (группа ${U.GROUP})\nPOST /echo — вернуть тело\nPOST /form — разобрать form-data\nЛимит тела: 1 МБ\n`);
  }

  if (req.method === 'POST' && (url.pathname === '/echo' || url.pathname === '/form')) {
    return U.readBody(req)                                   // data/end/error внутри readBody
      .then((buf) => (url.pathname === '/echo' ? echo(req, res, buf, ct) : form(req, res, buf, ct)));
  }

  if (url.pathname === '/echo' || url.pathname === '/form') {
    return U.sendJson(res, 405, { error: 'Method Not Allowed', status: 405 }, { Allow: 'POST' });
  }
  U.sendJson(res, 404, { error: 'Не найдено', status: 404 });
}

// POST /echo: возвращает тело с тем же Content-Type
function echo(req, res, buf, ct) {
  if (ct === 'application/json') {
    let data;
    try { data = JSON.parse(buf.toString('utf8')); }
    catch (e) { throw new U.HttpError(400, `Некорректный JSON: ${e.message}`); }
    // для группы 478: добавляем поле group
    const out = data && typeof data === 'object' && !Array.isArray(data) ? { ...data, group: U.GROUP } : { data, group: U.GROUP };
    return U.sendJson(res, 200, out);
  }
  if (ct === 'text/plain') return U.send(res, 200, buf, 'text/plain; charset=utf-8');              // как есть
  if (ct === 'application/x-www-form-urlencoded') return U.send(res, 200, buf, ct);                // как есть
  // application/octet-stream и всё остальное — бинарные данные возвращаем без изменений
  U.send(res, 200, buf, ct || 'application/octet-stream', { 'X-Body-Size': buf.length });
}

// POST /form: form-data -> объект
function form(req, res, buf, ct) {
  if (ct !== 'application/x-www-form-urlencoded') {
    throw new U.HttpError(415, 'Ожидается Content-Type: application/x-www-form-urlencoded');
  }
  const params = new URLSearchParams(buf.toString('utf8'));  // сам декодирует %D0%98... и "+" как пробел
  const obj = {};
  for (const [k, v] of params) obj[k] = k in obj ? [].concat(obj[k], v) : v; // повторяющиеся ключи -> массив
  U.sendJson(res, 200, obj);
}

const server = http.createServer((req, res) => {
  res.on('finish', () => {
    const size = req.bodySize !== undefined ? ` | тело: ${req.bodySize} байт | ${U.contentTypeOf(req) || 'без Content-Type'}` : '';
    console.log(`[${U.timestamp()}] ${req.method} ${req.url} ${res.statusCode}${size}`);
  });
  try {
    Promise.resolve(handle(req, res)).catch((err) => fail(res, err));
  } catch (err) {
    fail(res, err);
  }
});

// Единая обработка ошибок: 413, 400, 415, остальное — 500
function fail(res, err) {
  if (res.headersSent) return res.destroy();
  const status = err.status || 500;
  const message = status === 500 ? 'Внутренняя ошибка сервера' : err.message;
  if (status === 500) console.error(err);
  U.sendJson(res, status, { error: message, status });
}

server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Порт ${PORT} занят` : e.message); process.exit(1); });
server.listen(PORT, () => console.log(`Сервер запущен на порту ${PORT} (лимит тела: ${U.MAX_BODY / 1024} КБ)`));
