'use strict';
// ЛР №20, Задание 2: чтение и установка HTTP-заголовков
const http = require('http');
const U = require('./lib/http-utils');

const PORT = 3000;

// Заголовки, которые ставим на каждый ответ
function applyCommonHeaders(res) {
  res.setHeader('X-Powered-By', 'Node.js');
  res.setHeader('X-Group', U.utf8Header(U.GROUP));
  res.setHeader('Cache-Control', 'no-cache');
}

function handle(req, res) {
  res.on('finish', () => console.log(`[${U.timestamp()}] ${req.method} ${req.url} ${res.statusCode}`));
  applyCommonHeaders(res);

  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const isRead = req.method === 'GET' || req.method === 'HEAD'; // curl -I шлёт HEAD (тело Node отбрасывает сам)
  if (!isRead) return U.sendJson(res, 405, { error: 'Method Not Allowed', status: 405 }, { Allow: 'GET, HEAD' });

  // --- GET /headers: все входящие заголовки. Ключи в req.headers ВСЕГДА в нижнем регистре ---
  if (url.pathname === '/headers') {
    return U.sendJson(res, 200, {
      headers: req.headers,
      special: {                                   // популярные заголовки отдельно
        'user-agent': req.headers['user-agent'],
        accept: req.headers.accept,
        host: req.headers.host,
        'content-type': req.headers['content-type'] || null,
      },
      method: req.method,
      url: req.url,
      httpVersion: req.httpVersion,
    });
  }

  // --- GET /headers/set: установка заголовков ответа и работа с ними ---
  if (url.pathname === '/headers/set') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');                // setHeader
    res.setHeader('X-Student', U.utf8Header(U.STUDENT));                       // кастомный заголовок
    res.setHeader('X-Temp', 'temporary'); // значения заголовков — только latin1; кириллицу кодируйте через utf8Header()
    const before = res.hasHeader('X-Temp');                                    // hasHeader
    const group = res.getHeader('X-Group');                                    // getHeader
    res.removeHeader('X-Temp');                                                // removeHeader (до отправки!)
    const after = res.hasHeader('X-Temp');
    const rows = [
      ['res.getHeader("X-Powered-By")', res.getHeader('X-Powered-By')],
      ['res.hasHeader("X-Temp") до removeHeader', before],
      ['res.hasHeader("X-Temp") после removeHeader', after],
      ['res.getHeader("Cache-Control")', res.getHeader('Cache-Control')],
      ['res.getHeaderNames()', res.getHeaderNames().join(', ')],
    ];
    // body отправляем через res.end — заголовки после этого менять нельзя (res.headersSent === true)
    return res.end(U.htmlPage('Заголовки ответа',
      `<h1>Установленные заголовки</h1><p>Группа: ${U.GROUP} (X-Group в сыром виде: ${U.escapeHtml(Buffer.from(group, 'latin1').toString('utf8'))})</p>
       <table border="1" cellpadding="6">${rows.map(([k, v]) => `<tr><td><code>${U.escapeHtml(k)}</code></td><td>${U.escapeHtml(v)}</td></tr>`).join('')}</table>
       <p>Проверьте: <code>curl -I http://localhost:${PORT}/headers/set</code></p>`));
  }

  // --- GET /headers/check: проверка наличия заголовков ответа ---
  if (url.pathname === '/headers/check') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    const custom = url.searchParams.get('name'); // /headers/check?name=X-Group
    const result = {
      hasContentType: res.hasHeader('Content-Type'),
      hasXGroup: res.hasHeader('X-Group'),
      hasUnknown: res.hasHeader('X-Unknown'),
    };
    if (custom) result[`has:${custom}`] = res.hasHeader(custom);
    return res.end(JSON.stringify(result, null, 2));
  }

  U.sendJson(res, 404, { error: 'Не найдено', status: 404, routes: ['/headers', '/headers/set', '/headers/check'] });
}

// Обёртка: исключение внутри обработчика (например, недопустимый символ в заголовке) -> 500, а не падение процесса
const server = http.createServer((req, res) => {
  try {
    handle(req, res);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) U.sendJson(res, 500, { error: 'Внутренняя ошибка сервера', status: 500 });
    else res.destroy();
  }
});

server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Порт ${PORT} занят` : e.message); process.exit(1); });
server.listen(PORT, () => console.log(`Сервер запущен на порту ${PORT} (заголовки, группа ${U.GROUP})`));
