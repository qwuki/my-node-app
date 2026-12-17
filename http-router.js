'use strict';
// ЛР №20, Задание 4: маршрутизация по request.url и request.method (без фреймворков)
const http = require('http');
const U = require('./lib/http-utils');

const PORT = 3000;

// ---------- Данные ----------
let students = [
  { id: 1, name: 'Иван', group: U.GROUP },
  { id: 2, name: 'Мария', group: U.GROUP },
];
let nextId = 3;

// ---------- Таблица маршрутов: { method, pattern, handler } ----------
const routes = [];
const route = (method, pattern, handler) => routes.push({ method, pattern, ...compile(pattern), handler });

// "/users/:userId/posts/:postId" -> RegExp ^/users/([^/]+)/posts/([^/]+)/?$ + список имён параметров
function compile(pattern) {
  const names = [];
  const src = pattern.split('/').map((seg) => {
    if (seg.startsWith(':')) { names.push(seg.slice(1)); return '([^/]+)'; }
    return seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); // экранируем спецсимволы regexp
  }).join('/');
  return { regex: new RegExp(`^${src}/?$`), names };
}

// Поиск маршрута: найден | путь есть, но метод не тот (405) | нет совсем (404)
function match(method, pathname) {
  const allowed = [];
  for (const r of routes) {
    const m = r.regex.exec(pathname);
    if (!m) continue;
    if (r.method === method || (method === 'HEAD' && r.method === 'GET')) {
      const params = {};
      r.names.forEach((n, i) => { params[n] = decodeURIComponent(m[i + 1]); }); // декодируем %D0%98%D0%B2...
      return { route: r, params };
    }
    allowed.push(r.method);
  }
  return allowed.length ? { allowed: [...new Set(allowed)] } : null;
}

// ---------- Маршруты ----------
route('GET', '/', ({ res }) => U.sendJson(res, 200, {
  group: U.GROUP,
  routes: routes.map((r) => `${r.method} ${r.pattern}`),
}));

// Параметры пути
route('GET', '/users/:id', ({ res, params }) => U.sendJson(res, 200, { params }));
route('GET', '/users/:userId/posts/:postId', ({ res, params }) => U.sendJson(res, 200, { params }));

// Query-параметры со значениями по умолчанию: /search?q=hello&limit=10
route('GET', '/search', ({ res, query }) => {
  const q = query.get('q') || '';                         // по умолчанию — пустая строка
  const limit = Number(query.get('limit') ?? 10);         // по умолчанию — 10
  if (!Number.isInteger(limit) || limit < 1) throw new U.HttpError(400, 'limit должен быть целым числом >= 1');
  const found = students.filter((s) => s.name.toLowerCase().includes(q.toLowerCase())).slice(0, limit);
  U.sendJson(res, 200, { query: Object.fromEntries(query), q, limit, count: found.length, results: found });
});

// REST API студентов
route('GET', '/api/students', ({ res, query }) => {
  const group = query.get('group');
  U.sendJson(res, 200, group ? students.filter((s) => s.group === group) : students);
});

route('GET', '/api/students/:id', ({ res, params }) => U.sendJson(res, 200, findStudent(params.id)));

route('POST', '/api/students', async ({ req, res }) => {
  const data = await readJson(req);
  const name = validName(data.name);
  const student = { id: nextId++, name, group: typeof data.group === 'string' && data.group.trim() ? data.group.trim() : U.GROUP };
  students.push(student);
  U.sendJson(res, 201, student);
});

route('PUT', '/api/students/:id', async ({ req, res, params }) => {
  const student = findStudent(params.id);
  const data = await readJson(req);
  if (data.name === undefined && data.group === undefined) throw new U.HttpError(400, 'Нет полей для обновления (name, group)');
  if (data.name !== undefined) student.name = validName(data.name);
  if (data.group !== undefined) student.group = String(data.group).trim();
  U.sendJson(res, 200, student);
});

route('DELETE', '/api/students/:id', ({ res, params }) => {
  const student = findStudent(params.id);
  students = students.filter((s) => s.id !== student.id);
  U.sendJson(res, 200, { deleted: true, id: student.id });
});

// ---------- Вспомогательные ----------
function findStudent(idStr) {
  const s = /^\d+$/.test(idStr) ? students.find((x) => x.id === Number(idStr)) : undefined;
  if (!s) throw new U.HttpError(404, `Студент с id=${idStr} не найден`);
  return s;
}
function validName(name) {
  if (typeof name !== 'string' || !name.trim()) throw new U.HttpError(400, 'Поле name должно быть непустой строкой');
  return name.trim();
}
async function readJson(req) {
  if (U.contentTypeOf(req) !== 'application/json') throw new U.HttpError(415, 'Ожидается Content-Type: application/json');
  const buf = await U.readBody(req);
  try {
    const data = JSON.parse(buf.toString('utf8') || '{}');
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('нужен JSON-объект');
    return data;
  } catch (e) {
    throw new U.HttpError(400, `Некорректный JSON: ${e.message}`);
  }
}

// ---------- Сервер ----------
const server = http.createServer((req, res) => {
  // лог с префиксом группы: [2024-01-15 14:30:25] [478] GET /api/students 200
  res.on('finish', () => console.log(`[${U.timestamp()}] [${U.GROUP}] ${req.method} ${req.url} ${res.statusCode}`));

  const run = async () => {
    // new URL разделяет путь и query; searchParams сам декодирует URL-encoded значения
    const url = new URL(req.url, 'http://localhost');
    let found;
    try { found = match(req.method, url.pathname); }
    catch (e) { throw new U.HttpError(400, 'Некорректное URL-кодирование в пути'); }

    if (!found) throw new U.HttpError(404, `Маршрут ${req.url} не найден`);
    if (found.allowed) {
      res.setHeader('Allow', found.allowed.join(', '));
      throw new U.HttpError(405, `405 Method Not Allowed. Разрешено: ${found.allowed.join(', ')}`);
    }
    await found.route.handler({ req, res, params: found.params, query: url.searchParams });
  };

  run().catch((err) => {
    if (res.headersSent) return res.destroy();
    const status = err.status || 500;
    if (status === 500) console.error(err);
    U.sendJson(res, status, { error: status === 500 ? 'Внутренняя ошибка сервера' : err.message, status });
  });
});

server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Порт ${PORT} занят` : e.message); process.exit(1); });
server.listen(PORT, () => {
  console.log(`Сервер запущен на порту ${PORT}. Маршрутов: ${routes.length}`);
});
