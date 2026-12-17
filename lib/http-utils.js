'use strict';
// Общие помощники для ЛР №20 (только встроенные модули Node.js)
const GROUP = '478';
const STUDENT = 'Лискович Егор Вадимович';
const MAX_BODY = 1024 * 1024; // 1 МБ

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const pad = (n) => String(n).padStart(2, '0');
// YYYY-MM-DD HH:MM:SS
function timestamp(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

// HTTP-заголовки в Node должны содержать только latin1-символы. Кириллица ("478") вызвала бы
// ошибку ERR_INVALID_CHAR. Приём: превращаем UTF-8 байты строки в "latin1-строку" —
// в сеть уходят те же UTF-8 байты, и curl/браузер показывают нормальный текст.
const utf8Header = (value) => Buffer.from(String(value), 'utf8').toString('latin1');

const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function htmlPage(title, bodyHtml) {
  return `<!DOCTYPE html>
<html lang="ru"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>body{font-family:Arial,sans-serif;max-width:720px;margin:40px auto;padding:0 16px;color:#222}
h1{color:#2b5fd9}code,pre{background:#f1f3f8;padding:2px 6px;border-radius:4px}</style></head>
<body>${bodyHtml}</body></html>`;
}

function send(res, status, body, contentType, headers = {}) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body), 'utf8');
  res.writeHead(status, { 'Content-Type': contentType, 'Content-Length': buf.length, ...headers });
  res.end(buf);
}
const sendHtml = (res, status, html, headers) => send(res, status, html, 'text/html; charset=utf-8', headers);
const sendText = (res, status, text, headers) => send(res, status, text, 'text/plain; charset=utf-8', headers);
const sendJson = (res, status, obj, headers) =>
  send(res, status, JSON.stringify(obj, null, 2), 'application/json; charset=utf-8', headers);

// Чтение тела запроса: req — Readable Stream, данные приходят кусками (chunks).
// Chunks собираем как Buffer (безопасно для бинарных данных и многобайтных символов UTF-8).
// Если тело больше limit — лишние данные ОТБРАСЫВАЮТСЯ (память не растёт), а после окончания
// запроса промис отклоняется с 413. Если клиент шлёт больше limit + drainCap — соединение рвётся.
function readBody(req, { limit = MAX_BODY, drainCap = 10 * 1024 * 1024 } = {}) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    req.bodySize = 0;

    req.on('data', (chunk) => {
      size += chunk.length;
      req.bodySize = size;
      if (tooLarge) {
        if (size > limit + drainCap) { req.destroy(); reject(new HttpError(413, 'Payload Too Large')); }
        return;
      }
      if (size > limit) { tooLarge = true; chunks.length = 0; return; } // освобождаем накопленное
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) reject(new HttpError(413, 'Payload Too Large'));
      else resolve(Buffer.concat(chunks));
    });
    req.on('error', (err) => reject(err));
    req.on('aborted', () => reject(new HttpError(400, 'Соединение закрыто клиентом')));
  });
}

// Тип содержимого без параметров: "application/json; charset=utf-8" -> "application/json"
const contentTypeOf = (req) => (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();

module.exports = {
  GROUP, STUDENT, MAX_BODY, HttpError, timestamp, utf8Header, escapeHtml, htmlPage,
  send, sendHtml, sendText, sendJson, readBody, contentTypeOf,
};
