'use strict';
// ЛР №20, Задание 5: HTTP/HTTPS-сервер на чистом http: middleware, статика, кэш, стриминг, метрики
// Запуск: node http-advanced.js [--port=3000] [--https-port=3443] [--stream-mb=20]
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { pipeline: streamPipeline } = require('stream');
const crypto = require('crypto');

const U = require('./lib/http-utils');
const { createPipeline } = require('./lib/pipeline');
const { serveStatic } = require('./lib/static');
const { ensureCert } = require('./lib/cert');

// ---------- Настройки ----------
const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const m = a.match(/^--([^=]+)(?:=(.*))?$/);
  return m ? [m[1], m[2] === undefined ? true : m[2]] : [a, true];
}));
const HTTP_PORT = Number(args.port) || 3000;
const HTTPS_PORT = Number(args['https-port']) || 3443;
const STREAM_MB = Number(args['stream-mb']) || 20;
const PUBLIC_DIR = path.join(__dirname, 'public');
const BIG_FILE = path.join(__dirname, 'data', 'big-file.bin');
const ACCESS_LOG = path.join(__dirname, 'access.log');
const CACHE_TTL_MS = 60 * 1000;

const info = (m) => console.log(`[INFO] ${m}`);
const warn = (m) => console.log(`[WARN] ${m}`);

// ---------- Метрики ----------
const metrics = { total: 0, byMethod: {}, byStatus: {}, clientErrors: 0, startedAt: Date.now() };
const inc = (obj, key) => { obj[key] = (obj[key] || 0) + 1; };

// ---------- access.log ----------
const accessLog = fs.createWriteStream(ACCESS_LOG, { flags: 'a' });

// ---------- In-memory кэш GET-ответов (60 секунд) ----------
const cache = new Map(); // key -> { expires, body }
const cacheStats = { hits: 0, misses: 0, invalidations: 0 };

// Возвращает JSON из кэша или вычисляет заново (produce) и кладёт в кэш
function cachedJson(req, res, produce) {
  const key = req.url;
  const hit = cache.get(key);
  const headers = { 'Cache-Control': 'max-age=60' };
  if (hit && hit.expires > Date.now()) {
    cacheStats.hits++;
    headers['X-Cache'] = 'HIT';
    headers.Age = String(Math.round((Date.now() - hit.created) / 1000));
    return U.send(res, 200, hit.body, 'application/json; charset=utf-8', headers);
  }
  cacheStats.misses++;
  const body = JSON.stringify(produce(), null, 2);
  cache.set(key, { body, created: Date.now(), expires: Date.now() + CACHE_TTL_MS });
  headers['X-Cache'] = 'MISS';
  U.send(res, 200, body, 'application/json; charset=utf-8', headers);
}
// Инвалидация при изменении данных
function invalidateCache() {
  if (cache.size) cacheStats.invalidations++;
  cache.clear();
}

// ---------- Данные для демонстрации кэша ----------
let items = [{ id: 1, title: 'Первый элемент' }, { id: 2, title: 'Второй элемент' }];
let nextItemId = 3;

// ================== MIDDLEWARE ==================
// 1. Заголовки на все ответы
function groupHeaders(req, res, next) {
  res.setHeader('X-Group', U.utf8Header(U.GROUP));
  res.setHeader('X-Powered-By', 'Node.js');
  res.setHeader('X-Request-Id', crypto.randomUUID());
  next();
}

// 2. Логирование и метрики (по событию 'close' — срабатывает и при обрыве соединения)
function requestLogger(req, res, next) {
  const started = Date.now();

  // Считаем отправленные байты, чтобы отличить настоящий обрыв от случая, когда клиент закрыл
  // соединение сразу после получения всего тела (Content-Length байт), раньше чем сервер вызвал end().
  let bytes = 0;
  const len = (c) => (c == null || typeof c === 'function' ? 0 : Buffer.byteLength(c));
  const write = res.write.bind(res);
  const end = res.end.bind(res);
  res.write = (c, ...a) => { bytes += len(c); return write(c, ...a); };
  res.end = (c, ...a) => { bytes += len(c); return end(c, ...a); };

  res.on('close', () => {
    const declared = Number(res.getHeader('content-length'));
    const complete = res.writableEnded || (declared > 0 && bytes >= declared);
    const status = complete ? res.statusCode : 499; // 499 — клиент оборвал соединение до конца ответа
    metrics.total++;
    inc(metrics.byMethod, req.method);
    inc(metrics.byStatus, status);
    const line = `[${U.timestamp()}] [${U.GROUP}] ${req.method} ${req.url} ${status}`;
    console.log(`${line} (${Date.now() - started}ms)`);
    accessLog.write(line + '\n');
  });
  next();
}

// 3. Роутер
async function router(req, res, next) {
  const pathname = req.url.split('?')[0];
  const read = req.method === 'GET' || req.method === 'HEAD';
  const methodNotAllowed = (allow) => U.sendJson(res, 405, { error: 'Method Not Allowed', status: 405 }, { Allow: allow });

  if (pathname === '/') {
    if (!read) return methodNotAllowed('GET, HEAD');
    const tls = req.socket.encrypted;
    const text = tls
      ? `=== HTTPS работает! ===\nГруппа: ${U.GROUP}\nПротокол: ${req.socket.getProtocol()}, шифр: ${req.socket.getCipher().name}\n`
      : `=== HTTP работает (без шифрования) ===\nГруппа: ${U.GROUP}\nHTTPS: https://localhost:${HTTPS_PORT}/ (curl -k)\n`;
    return U.sendText(res, 200, text);
  }

  if (pathname === '/static' || pathname.startsWith('/static/')) {
    if (!read) return methodNotAllowed('GET, HEAD');
    return serveStatic(req, res, { root: PUBLIC_DIR, prefix: '/static/', maxAge: 60 });
  }

  if (pathname === '/stream') {
    if (!read) return methodNotAllowed('GET, HEAD');
    return streamBigFile(req, res);
  }

  if (pathname === '/metrics') {
    if (!read) return methodNotAllowed('GET, HEAD');
    return U.sendJson(res, 200, {
      group: U.GROUP,
      total: metrics.total,
      byMethod: metrics.byMethod,
      byStatus: metrics.byStatus,
      clientErrors: metrics.clientErrors,
      cache: { ...cacheStats, size: cache.size },
      uptime: Math.floor((Date.now() - metrics.startedAt) / 1000),
    }, { 'Cache-Control': 'no-store' });
  }

  // Какие middleware отработали для этого запроса
  if (pathname === '/middleware') {
    return U.sendJson(res, 200, { group: U.GROUP, executed: req.trace, note: 'порядок вызова middleware для этого запроса' });
  }

  // Тест обработки ошибок
  if (pathname === '/error') throw new Error('Тестовая синхронная ошибка');
  if (pathname === '/async-error') {
    await new Promise((r) => setTimeout(r, 50));
    throw new Error('Тестовая асинхронная ошибка');
  }

  // API для демонстрации кэша
  if (pathname === '/api/items') {
    if (read) return cachedJson(req, res, () => ({ generatedAt: new Date().toISOString(), items }));
    if (req.method === 'POST') {
      if (U.contentTypeOf(req) !== 'application/json') throw new U.HttpError(415, 'Ожидается application/json');
      let data;
      try { data = JSON.parse((await U.readBody(req)).toString('utf8')); }
      catch (e) { if (e.status) throw e; throw new U.HttpError(400, 'Некорректный JSON'); }
      if (!data || typeof data.title !== 'string' || !data.title.trim()) throw new U.HttpError(400, 'Поле title обязательно');
      const item = { id: nextItemId++, title: data.title.trim() };
      items.push(item);
      invalidateCache(); // данные изменились -> кэш сбрасываем
      return U.sendJson(res, 201, item);
    }
    return methodNotAllowed('GET, HEAD, POST');
  }
  const m = pathname.match(/^\/api\/items\/(\d+)$/);
  if (m) {
    if (req.method !== 'DELETE') return methodNotAllowed('DELETE');
    const id = Number(m[1]);
    if (!items.some((i) => i.id === id)) throw new U.HttpError(404, `Элемент ${id} не найден`);
    items = items.filter((i) => i.id !== id);
    invalidateCache();
    return U.sendJson(res, 200, { deleted: true, id });
  }

  next(); // никто не обработал -> следующий middleware (404)
}

// 4. 404
function notFound(req, res) {
  U.sendJson(res, 404, { error: `Маршрут ${req.method} ${req.url} не найден`, status: 404 });
}

// 5. Обработчик ошибок (4 аргумента)
function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  if (status >= 500) console.error(`[ERROR] ${req.method} ${req.url}: ${err.stack || err.message}`);
  if (res.headersSent) return res.destroy();
  U.sendJson(res, status, { error: status >= 500 ? 'Внутренняя ошибка сервера' : err.message, status });
}

const app = createPipeline().use(groupHeaders).use(requestLogger).use(router).use(notFound).use(errorHandler);

// ================== СТРИМИНГ ==================
async function ensureBigFile(mb) {
  const size = mb * 1024 * 1024;
  try { if ((await fs.promises.stat(BIG_FILE)).size === size) return; } catch { /* нет файла */ }
  fs.mkdirSync(path.dirname(BIG_FILE), { recursive: true });
  info(`Создание тестового файла ${mb} МБ для /stream ...`);
  await new Promise((resolve, reject) => {
    const ws = fs.createWriteStream(BIG_FILE);
    const chunk = crypto.randomBytes(1024 * 1024);
    let written = 0;
    (function write() {
      while (written < size) {
        written += chunk.length;
        if (!ws.write(chunk)) return ws.once('drain', write); // учитываем backpressure
      }
      ws.end();
    })();
    ws.on('finish', resolve);
    ws.on('error', reject);
  });
}

async function streamBigFile(req, res) {
  let stat;
  try { stat = await fs.promises.stat(BIG_FILE); } catch { throw new U.HttpError(503, 'Файл для стриминга ещё не готов'); }
  res.writeHead(200, {
    'Content-Type': 'application/octet-stream',
    'Content-Length': stat.size,
    'Content-Disposition': 'attachment; filename="big-file.bin"',
    'Cache-Control': 'no-store',
  });
  if (req.method === 'HEAD') return res.end();

  const rs = fs.createReadStream(BIG_FILE, { highWaterMark: 64 * 1024 }); // читаем кусками по 64 КБ
  let sent = 0;
  let mark = 10;
  rs.on('data', (chunk) => {                          // прогресс передачи
    sent += chunk.length;
    const pct = Math.floor((sent / stat.size) * 100);
    while (pct >= mark && mark <= 100) { console.log(`[stream] ${mark}% (${(sent / 1048576).toFixed(1)} из ${(stat.size / 1048576).toFixed(1)} МБ)`); mark += 10; }
  });
  // pipeline = pipe() + корректное закрытие потоков при ошибке/обрыве клиента
  streamPipeline(rs, res, (err) => {
    if (err && sent < stat.size) console.log(`[stream] передача прервана клиентом на ${(sent / 1048576).toFixed(1)} МБ (${err.code || err.message})`);
    else console.log('[stream] передача завершена');
  });
}

// ================== СЕРВЕРЫ ==================
const handler = (req, res) => app.handle(req, res);
const servers = [];

function attachErrorHandlers(server, label) {
  server.on('error', (e) => {
    console.error(`[ERROR] ${label}: ${e.code === 'EADDRINUSE' ? 'порт уже занят' : e.message}`);
    process.exit(1);
  });
  // Некорректный HTTP-запрос (мусор вместо запроса): отвечаем 400 и закрываем соединение
  server.on('clientError', (err, socket) => {
    metrics.clientErrors++;
    warn(`${label}: clientError — ${err.code || err.message}`);
    if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    else socket.destroy();
  });
}

async function main() {
  await ensureBigFile(STREAM_MB);

  const httpServer = http.createServer(handler);
  attachErrorHandlers(httpServer, 'HTTP');
  await new Promise((r) => httpServer.listen(HTTP_PORT, r));
  servers.push(httpServer);
  info(`HTTP-сервер запущен на порту ${HTTP_PORT}`);

  const cert = await ensureCert(path.join(__dirname, 'certs'));
  if (cert) {
    const httpsServer = https.createServer({ key: cert.key, cert: cert.cert }, handler);
    attachErrorHandlers(httpsServer, 'HTTPS');
    await new Promise((r) => httpsServer.listen(HTTPS_PORT, r));
    servers.push(httpsServer);
    info(`HTTPS-сервер запущен на порту ${HTTPS_PORT} (самоподписанный сертификат: ${cert.how})`);
  } else {
    warn('HTTPS отключён: не удалось создать сертификат. Выполните "npm i selfsigned" или установите openssl.');
  }
  info(`Группа: ${U.GROUP}`);
  info('Ctrl+C для корректного завершения');
}

// ---------- Корректное завершение по SIGINT ----------
let closing = false;
function shutdown(signal) {
  if (closing) return;
  closing = true;
  console.log(`\n[INFO] Получен ${signal}, останавливаю серверы...`);
  let pending = servers.length;
  const finish = () => {
    accessLog.end(() => {
      console.log(`[INFO] Обработано запросов: ${metrics.total}. Логи сохранены в access.log. Сервер остановлен.`);
      process.exit(0);
    });
  };
  if (!pending) return finish();
  servers.forEach((s) => {
    s.close(() => { if (--pending === 0) finish(); }); // перестаём принимать новые соединения
    s.closeIdleConnections?.();                          // закрываем keep-alive соединения без активных запросов
  });
  setTimeout(() => servers.forEach((s) => s.closeAllConnections?.()), 2000).unref(); // долгие стримы — принудительно
  setTimeout(() => process.exit(1), 5000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

main().catch((e) => { console.error('[ERROR]', e); process.exit(1); });
