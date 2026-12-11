/**
 * Задание 4. API библиотеки: фильтрация, пагинация, сортировка, поиск, статистика
 * Запуск: node task4.js
 * Все операции дополнительно пишутся в файл operations.log
 */
const fs = require('fs').promises;
const path = require('path');
const express = require('express');

const app = express();
const PORT = 3000;
const LOG_FILE = path.join(__dirname, 'operations.log');
const CURRENT_YEAR = new Date().getFullYear();

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const books = [
  { id: 1, title: 'Война и мир', author: 'Толстой', year: 1869, genre: 'роман' },
  { id: 2, title: 'Анна Каренина', author: 'Толстой', year: 1877, genre: 'роман' },
  { id: 3, title: 'Преступление и наказание', author: 'Достоевский', year: 1866, genre: 'роман' },
  { id: 4, title: 'Идиот', author: 'Достоевский', year: 1869, genre: 'роман' },
  { id: 5, title: 'Мастер и Маргарита', author: 'Булгаков', year: 1967, genre: 'роман' },
  { id: 6, title: 'Собачье сердце', author: 'Булгаков', year: 1925, genre: 'повесть' },
  { id: 7, title: 'Евгений Онегин', author: 'Пушкин', year: 1833, genre: 'поэзия' },
  { id: 8, title: 'Капитанская дочка', author: 'Пушкин', year: 1836, genre: 'повесть' },
  { id: 9, title: 'Ревизор', author: 'Гоголь', year: 1836, genre: 'пьеса' },
  { id: 10, title: 'Мёртвые души', author: 'Гоголь', year: 1842, genre: 'поэма' },
  { id: 11, title: '1984', author: 'Оруэлл', year: 1949, genre: 'антиутопия' },
  { id: 12, title: 'Скотный двор', author: 'Оруэлл', year: 1945, genre: 'повесть' },
];
let nextId = 13;

/** Запись операции в файл (асинхронно); сбой логирования не ломает запрос */
async function logOperation(text) {
  const line = `[${new Date().toISOString()}] ${text}\n`;
  try {
    await fs.appendFile(LOG_FILE, line, 'utf8');
  } catch (err) {
    console.error('Не удалось записать лог:', err.message);
  }
}

/** Преобразует query-параметр в целое число; бросает 400 при ошибке */
function intParam(value, name, min = -Infinity) {
  if (value === undefined) return undefined;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min) throw new HttpError(400, `Параметр ${name} должен быть целым числом`);
  return n;
}

/** Валидация книги. partial = true для PUT. Возвращает текст ошибки или null */
function validateBook(body, partial = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'Тело запроса должно быть JSON-объектом';
  const { title, author, year, genre } = body;
  if (partial && [title, author, year, genre].every((v) => v === undefined)) {
    return 'Передайте хотя бы одно поле: title, author, year, genre';
  }
  if (!partial || title !== undefined) {
    if (typeof title !== 'string' || title.trim() === '') return 'Название (title) не должно быть пустым';
  }
  if (!partial || author !== undefined) {
    if (typeof author !== 'string' || author.trim() === '') return 'Автор (author) не должен быть пустым';
  }
  if (!partial || year !== undefined) {
    if (!Number.isInteger(year) || year < 1000 || year > CURRENT_YEAR) {
      return `Год (year) должен быть целым числом от 1000 до ${CURRENT_YEAR}`;
    }
  }
  if (genre !== undefined && (typeof genre !== 'string' || genre.trim() === '')) {
    return 'Жанр (genre) должен быть непустой строкой';
  }
  return null;
}

function findBook(id) {
  const book = books.find((b) => b.id === Number(id));
  if (!book) throw new HttpError(404, 'Книга не найдена');
  return book;
}

/** Дубликат = такое же название и автор (без учёта регистра); exceptId — исключить саму книгу при PUT */
function isDuplicate(title, author, exceptId) {
  return books.some((b) => b.id !== exceptId &&
    b.title.toLowerCase() === title.trim().toLowerCase() &&
    b.author.toLowerCase() === author.trim().toLowerCase());
}

app.use(express.json());

// GET /api/books?author=&year=&yearFrom=&yearTo=&search=&sort=&limit=&page=
app.get('/api/books', asyncHandler(async (req, res) => {
  const { author, search, sort } = req.query;
  const year = intParam(req.query.year, 'year');
  const yearFrom = intParam(req.query.yearFrom, 'yearFrom');
  const yearTo = intParam(req.query.yearTo, 'yearTo');
  const limit = intParam(req.query.limit, 'limit', 1) ?? 10;
  const page = intParam(req.query.page, 'page', 1) ?? 1;

  let result = [...books];

  // 1) Фильтрация
  if (author) result = result.filter((b) => b.author.toLowerCase().includes(String(author).toLowerCase()));
  if (year !== undefined) result = result.filter((b) => b.year === year);
  if (yearFrom !== undefined) result = result.filter((b) => b.year >= yearFrom);
  if (yearTo !== undefined) result = result.filter((b) => b.year <= yearTo);

  // 2) Поиск по названию или автору
  if (search) {
    const q = String(search).toLowerCase();
    result = result.filter((b) => b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q));
  }

  // 3) Сортировка: title, -year ("-" = по убыванию)
  if (sort) {
    const desc = String(sort).startsWith('-');
    const field = desc ? String(sort).slice(1) : String(sort);
    if (!['id', 'title', 'author', 'year', 'genre'].includes(field)) {
      throw new HttpError(400, 'Недопустимое поле сортировки (id, title, author, year, genre)');
    }
    result.sort((a, b) => {
      const cmp = typeof a[field] === 'string' ? a[field].localeCompare(b[field], 'ru') : a[field] - b[field];
      return desc ? -cmp : cmp;
    });
  }

  // 4) Пагинация (после фильтров, чтобы total был по найденным)
  const total = result.length;
  const data = result.slice((page - 1) * limit, page * limit);

  await logOperation(`GET /api/books query=${JSON.stringify(req.query)} -> ${data.length} из ${total}`);
  res.json({ total, page, limit, totalPages: Math.ceil(total / limit), data });
}));

// GET /api/books/stats — статистика (ДО /:id!)
app.get('/api/books/stats', asyncHandler(async (req, res) => {
  const byAuthor = {};
  const byGenre = {};
  for (const b of books) {
    byAuthor[b.author] = (byAuthor[b.author] || 0) + 1;
    const g = b.genre || 'не указан';
    byGenre[g] = (byGenre[g] || 0) + 1;
  }
  const years = books.map((b) => b.year);
  await logOperation('GET /api/books/stats');
  res.json({
    total: books.length,
    byAuthor,
    byGenre,
    oldestYear: years.length ? Math.min(...years) : null,
    newestYear: years.length ? Math.max(...years) : null,
  });
}));

// GET /api/books/:id
app.get('/api/books/:id', asyncHandler(async (req, res) => {
  const book = findBook(req.params.id);
  await logOperation(`GET /api/books/${book.id}`);
  res.json(book);
}));

// POST /api/books
app.post('/api/books', asyncHandler(async (req, res) => {
  const body = req.body ?? {};
  const err = validateBook(body);
  if (err) throw new HttpError(400, err);
  if (isDuplicate(body.title, body.author)) {
    throw new HttpError(409, 'Книга с таким названием и автором уже существует');
  }
  const book = {
    id: nextId++, title: body.title.trim(), author: body.author.trim(),
    year: body.year, genre: body.genre ? body.genre.trim() : 'не указан',
  };
  books.push(book);
  await logOperation(`CREATE книга id=${book.id} "${book.title}" (${book.author})`);
  res.status(201).json(book);
}));

// PUT /api/books/:id
app.put('/api/books/:id', asyncHandler(async (req, res) => {
  const book = findBook(req.params.id);
  const body = req.body ?? {};
  const err = validateBook(body, true);
  if (err) throw new HttpError(400, err);

  const newTitle = body.title !== undefined ? body.title : book.title;
  const newAuthor = body.author !== undefined ? body.author : book.author;
  if (isDuplicate(newTitle, newAuthor, book.id)) {
    throw new HttpError(409, 'Книга с таким названием и автором уже существует');
  }
  book.title = newTitle.trim();
  book.author = newAuthor.trim();
  if (body.year !== undefined) book.year = body.year;
  if (body.genre !== undefined) book.genre = body.genre.trim();

  await logOperation(`UPDATE книга id=${book.id}`);
  res.json(book);
}));

// DELETE /api/books/:id
app.delete('/api/books/:id', asyncHandler(async (req, res) => {
  const book = findBook(req.params.id);
  books.splice(books.indexOf(book), 1);
  await logOperation(`DELETE книга id=${book.id} "${book.title}"`);
  res.json({ message: 'Книга успешно удалена' });
}));

app.use((req, res) => {
  res.status(404).json({ error: 'Маршрут не найден', status: 404 });
});

app.use((err, req, res, next) => {
  let status = err.status || 500;
  let message = status === 500 ? 'Внутренняя ошибка сервера' : err.message;
  if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Некорректный JSON в теле запроса';
  }
  res.status(status).json({ error: message, status });
});

app.listen(PORT, () => console.log(`🚀 Сервер запущен на http://localhost:${PORT}`));
