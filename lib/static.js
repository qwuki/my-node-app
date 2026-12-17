'use strict';
// Отдача статических файлов: MIME, ETag, If-Modified-Since, 304, защита от path traversal
const fs = require('fs');
const path = require('path');
const { pipeline } = require('stream');
const { HttpError } = require('./http-utils');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.pdf': 'application/pdf', '.zip': 'application/zip',
};
const mimeOf = (file) => MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';

const inside = (root, p) => p === root || p.startsWith(root + path.sep);

async function serveStatic(req, res, { root, prefix = '/static/', maxAge = 60 }) {
  root = path.resolve(root);
  // ВАЖНО: берём СЫРОЙ путь из req.url. new URL() заранее "схлопнул" бы "/static/../secret.txt" в "/secret.txt"
  const rawPath = req.url.split('?')[0];
  let rel;
  try { rel = decodeURIComponent(rawPath.slice(prefix.length)); }
  catch { throw new HttpError(400, 'Некорректное URL-кодирование'); }
  if (rel.includes('\0')) throw new HttpError(400, 'Недопустимый символ в пути');
  if (rel === '' || rel.endsWith('/')) rel += 'index.html';

  // 1) Защита от path traversal (../): итоговый абсолютный путь обязан лежать внутри public/
  const filePath = path.resolve(root, rel);
  if (!inside(root, filePath)) throw new HttpError(403, 'Forbidden');

  let stat;
  try {
    // 2) Защита от симлинков, выводящих за пределы root
    const real = await fs.promises.realpath(filePath);
    if (!inside(await fs.promises.realpath(root), real)) throw new HttpError(403, 'Forbidden');
    stat = await fs.promises.stat(real);
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(404, 'Файл не найден');
  }
  if (!stat.isFile()) throw new HttpError(404, 'Файл не найден');

  // Валидаторы кэша
  const etag = `"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  const lastModified = stat.mtime.toUTCString();
  const cacheHeaders = { ETag: etag, 'Last-Modified': lastModified, 'Cache-Control': `public, max-age=${maxAge}` };

  // 3) Условные запросы: If-None-Match имеет приоритет над If-Modified-Since
  const inm = req.headers['if-none-match'];
  const ims = req.headers['if-modified-since'];
  let notModified = false;
  if (inm) {
    notModified = inm.split(',').map((s) => s.trim().replace(/^W\//, '')).some((t) => t === etag || t === '*');
  } else if (ims) {
    const since = Date.parse(ims);
    notModified = !Number.isNaN(since) && Math.floor(stat.mtimeMs / 1000) * 1000 <= since;
  }
  if (notModified) {
    res.writeHead(304, cacheHeaders); // 304: тело не отправляется
    return res.end();
  }

  res.writeHead(200, { ...cacheHeaders, 'Content-Type': mimeOf(filePath), 'Content-Length': stat.size });
  if (req.method === 'HEAD') return res.end();
  // 4) Потоковая отдача: файл не загружается в память целиком
  pipeline(fs.createReadStream(filePath), res, () => {});
}

module.exports = { serveStatic, mimeOf };
