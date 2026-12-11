/**
 * Задание 3. Middleware: логирование, сжатие, ограничение скорости, ошибки
 * Запуск: node task3.js
 * Для демонстрации лимита: RATE_LIMIT=5 node task3.js
 * Маршруты: /books, /books/:id, /big, /error, /async-error
 */
const express = require('express');
const compression = require('compression');
const { rateLimit } = require('express-rate-limit');

const app = express();
const PORT = 3000;
const LIMIT = Number(process.env.RATE_LIMIT) || 100; // запросов в минуту с одного IP

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Обёртка для async-обработчиков: ошибки уходят в error-middleware */
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Формат даты: 2024-01-15 14:30:25 */
function formatDate(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ` +
         `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

// ---------- 1. Logger ----------
// Событие 'finish' наступает, когда ответ полностью отправлен — тогда уже известны статус и время
function logger(req, res, next) {
  const start = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - start;
    console.log(`[${formatDate(new Date(start))}] ${req.method} ${req.path} ${res.statusCode} - ${ms}ms`);
  });
  next();
}

// ---------- 3. Rate limiter ----------
const limiter = rateLimit({
  windowMs: 60 * 1000,        // окно в 1 минуту
  limit: LIMIT,               // максимум запросов за окно с одного IP
  standardHeaders: true,      // заголовки RateLimit-Limit / RateLimit-Remaining / RateLimit-Reset
  legacyHeaders: true,        // заголовки X-RateLimit-Limit / X-RateLimit-Remaining
  handler: (req, res) => {    // ответ при превышении лимита
    res.status(429).json({ error: 'Слишком много запросов, попробуйте позже', status: 429 });
  },
});

// Порядок: logger -> compression -> rate limiter -> json -> маршруты -> 404 -> ошибки
app.use(logger);
app.use(compression());       // ---------- 2. Сжатие (gzip/deflate по заголовку Accept-Encoding)
app.use(limiter);
app.use(express.json());

const books = [
  { id: 1, title: 'Война и мир', author: 'Толстой', year: 1869 },
  { id: 2, title: 'Преступление и наказание', author: 'Достоевский', year: 1866 },
  { id: 3, title: 'Мастер и Маргарита', author: 'Булгаков', year: 1967 },
];
let nextId = 4;

app.get('/books', (req, res) => res.json(books));

app.get('/books/:id', (req, res) => {
  const book = books.find((b) => b.id === Number(req.params.id));
  if (!book) throw new HttpError(404, 'Книга не найдена');
  res.json(book);
});

app.post('/books', (req, res) => {
  const { title, author, year } = req.body ?? {};
  if (!title || !author || !Number.isInteger(year)) {
    throw new HttpError(400, 'Поля title, author и year обязательны');
  }
  const book = { id: nextId++, title, author, year };
  books.push(book);
  res.status(201).json(book);
});

// Большой ответ (>1 КБ), чтобы увидеть сжатие: в заголовках будет Content-Encoding
app.get('/big', (req, res) => {
  res.json(Array.from({ length: 300 }, (_, i) => ({
    id: i + 1, title: `Книга номер ${i + 1}`, author: 'Автор', year: 1900 + (i % 120),
  })));
});

// ---------- 5. Маршруты для проверки ошибок ----------
app.get('/error', () => {
  throw new Error('Тестовая ошибка');                    // синхронная ошибка
});

app.get('/async-error', asyncHandler(async () => {
  await new Promise((resolve) => setTimeout(resolve, 100));
  throw new Error('Тестовая асинхронная ошибка');         // ошибка после await
}));

// Неизвестный маршрут
app.use((req, res) => {
  res.status(404).json({ error: 'Маршрут не найден', status: 404 });
});

// ---------- 4. Централизованная обработка ошибок ----------
app.use((err, req, res, next) => {
  let status = err.status || 500;
  let message = status === 500 ? 'Внутренняя ошибка сервера' : err.message;
  if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Некорректный JSON в теле запроса';
  }
  if (status === 500) console.error('Ошибка:', err.message);
  res.status(status).json({ error: message, status });
});

app.listen(PORT, () => {
  console.log(`🚀 Сервер запущен на http://localhost:${PORT} (лимит: ${LIMIT} запросов/мин)`);
});
