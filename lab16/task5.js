/**
 * Задание 5. Полноценное REST API библиотеки:
 * генерация 100 книг, JWT-аутентификация, роли, Joi-валидация,
 * кэш (in-memory, 5 минут), экспорт/импорт CSV, Swagger (/api-docs).
 *
 * Запуск: node task5.js
 * Администратор по умолчанию: admin@lab16.local / admin123
 */
const express = require('express');
const compression = require('compression');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const Joi = require('joi');
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./swagger5');

const app = express();
const PORT = 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'lab16-dev-secret';
const CACHE_TTL_MS = 5 * 60 * 1000;           // время жизни кэша: 5 минут
const BASE_GROUP = 'ББМО-01-23';              // от номера группы зависят генерируемые данные
const CURRENT_YEAR = new Date().getFullYear();
const GENRES = ['роман', 'фантастика', 'детектив', 'фэнтези', 'история', 'научпоп', 'поэзия', 'приключения'];

class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// =====================================================================
// 1. ГЕНЕРАЦИЯ ДАННЫХ
// Генератор псевдослучайных чисел "засевается" номером группы: для одной и той же
// группы при каждом запуске получается один и тот же набор из 100 книг.
// =====================================================================
function hashString(str) {                    // строка -> число (хеш FNV-1a)
  let h = 2166136261;
  for (const ch of str) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function mulberry32(seed) {                    // генератор псевдослучайных чисел
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(hashString(BASE_GROUP));
const randInt = (min, max) => Math.floor(rand() * (max - min + 1)) + min;
const pick = (arr) => arr[Math.floor(rand() * arr.length)];

// ISBN-13: контрольная цифра считается по весам 1 и 3
function isbnCheckDigit(d12) {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(d12[i]) * (i % 2 === 0 ? 1 : 3);
  return (10 - (sum % 10)) % 10;
}
function isValidIsbn13(value) {
  const d = String(value).replace(/[-\s]/g, '');
  return /^\d{13}$/.test(d) && isbnCheckDigit(d.slice(0, 12)) === Number(d[12]);
}
const usedIsbns = new Set();
function generateIsbn(random) {
  let isbn;
  do {
    const body = '9785' + String(Math.floor(random() * 1e8)).padStart(8, '0');
    isbn = body + isbnCheckDigit(body);
  } while (usedIsbns.has(isbn));
  usedIsbns.add(isbn);
  return isbn;
}

// Названия: "прилагательное + существительное" с согласованием по роду
const nouns = [
  ['дом', 0], ['город', 0], ['лес', 0], ['сад', 0], ['ключ', 0], ['мост', 0],
  ['остров', 0], ['путь', 0], ['голос', 0], ['закат', 0],
  ['река', 1], ['звезда', 1], ['дорога', 1], ['тень', 1], ['башня', 1],
  ['ночь', 1], ['тайна', 1], ['память', 1],
  ['море', 2], ['окно', 2], ['письмо', 2], ['зеркало', 2], ['сердце', 2], ['эхо', 2],
];
const adjectives = [
  ['Тихий', 'Тихая', 'Тихое'], ['Последний', 'Последняя', 'Последнее'],
  ['Забытый', 'Забытая', 'Забытое'], ['Старый', 'Старая', 'Старое'],
  ['Тёмный', 'Тёмная', 'Тёмное'], ['Холодный', 'Холодная', 'Холодное'],
  ['Золотой', 'Золотая', 'Золотое'], ['Далёкий', 'Далёкая', 'Далёкое'],
  ['Потерянный', 'Потерянная', 'Потерянное'], ['Белый', 'Белая', 'Белое'],
];
const surnames = ['Лисицын', 'Воронцов', 'Белозёров', 'Громов', 'Ястребов', 'Морозов', 'Тихомиров',
  'Ковалёв', 'Рябинин', 'Соловьёв', 'Орлов', 'Зайцев', 'Крылов', 'Фролов', 'Седов',
  'Волкова', 'Миронова', 'Беляева', 'Назарова', 'Климова'];
const initials = ['А.', 'Б.', 'В.', 'Г.', 'Д.', 'Е.', 'И.', 'К.', 'Л.', 'М.', 'Н.', 'О.', 'П.', 'С.', 'Т.'];
const readers = ['Анна К.', 'Игорь П.', 'Мария С.', 'Олег Д.', 'Елена В.', 'Павел Н.', 'Ирина Т.'];
const reviewTexts = ['Отличная книга, читается на одном дыхании.', 'Неплохо, но концовка слабоватая.',
  'Рекомендую всем, кто любит жанр.', 'Интересный сюжет и живые герои.', 'Не моё, но написано качественно.',
  'Перечитаю ещё раз.'];

const books = [];
let nextBookId = 1;
let nextReviewId = 1;

// Все возможные пары (прилагательное, существительное), перемешиваем и берём 100 уникальных названий
const combos = [];
for (const [noun, gender] of nouns) for (const adj of adjectives) combos.push(`${adj[gender]} ${noun}`);
for (let i = combos.length - 1; i > 0; i--) {              // перемешивание Фишера — Йейтса
  const j = Math.floor(rand() * (i + 1));
  [combos[i], combos[j]] = [combos[j], combos[i]];
}
for (let i = 0; i < 100; i++) {
  const totalCopies = randInt(1, 5);
  const book = {
    id: nextBookId++,
    isbn: generateIsbn(rand),
    title: combos[i],
    author: `${pick(surnames)} ${pick(initials)}`,
    year: randInt(1950, 2024),
    genre: pick(GENRES),
    totalCopies,
    availableCopies: randInt(0, totalCopies),               // данные о наличии книг
    reviews: [],
  };
  const n = randInt(0, 3);
  for (let r = 0; r < n; r++) {
    book.reviews.push({
      id: nextReviewId++, userId: null, userName: pick(readers), rating: randInt(2, 5),
      text: pick(reviewTexts), createdAt: new Date(Date.UTC(2025, randInt(0, 11), randInt(1, 28))).toISOString(),
    });
  }
  books.push(book);
}

// Пользователи: администратор создаётся заранее
const users = [{
  id: 1, email: 'admin@lab16.local', name: 'Администратор',
  passwordHash: bcrypt.hashSync('admin123', 10), role: 'admin',
}];
let nextUserId = 2;

// =====================================================================
// 2. ВАЛИДАЦИЯ (Joi) + кастомные правила: ISBN, год издания, жанр
// =====================================================================
const isbnRule = (v, h) => (isValidIsbn13(v) ? v.replace(/[-\s]/g, '')
  : h.message('ISBN должен быть корректным ISBN-13 (13 цифр с верной контрольной цифрой)'));
const yearRule = (v, h) => (v >= 1000 && v <= CURRENT_YEAR ? v
  : h.message(`год издания должен быть от 1000 до ${CURRENT_YEAR}`));
const genreRule = (v, h) => (GENRES.includes(v.toLowerCase()) ? v.toLowerCase()
  : h.message(`жанр должен быть одним из: ${GENRES.join(', ')}`));

const joiOptions = {
  abortEarly: false, stripUnknown: true, convert: true,
  errors: { wrap: { label: false } },
  messages: {                                  // русские тексты ошибок
    'any.required': '{{#label}} обязательно',
    'string.base': '{{#label}} должно быть строкой',
    'string.empty': '{{#label}} не должно быть пустым',
    'string.min': '{{#label}} слишком короткое (минимум {{#limit}} симв.)',
    'string.max': '{{#label}} слишком длинное (максимум {{#limit}} симв.)',
    'string.email': '{{#label}} должен быть корректным email',
    'string.pattern.base': '{{#label}} имеет недопустимое значение',
    'number.base': '{{#label}} должно быть числом',
    'number.integer': '{{#label}} должно быть целым числом',
    'number.min': '{{#label}} должно быть не меньше {{#limit}}',
    'number.max': '{{#label}} должно быть не больше {{#limit}}',
    'boolean.base': '{{#label}} должно быть true или false',
    'any.only': '{{#label}} имеет недопустимое значение',
    'object.min': 'Передайте хотя бы одно поле',
  },
};

const bookFields = {
  title: Joi.string().trim().max(200),
  author: Joi.string().trim().max(120),
  year: Joi.number().integer().custom(yearRule),
  genre: Joi.string().trim().custom(genreRule),
  isbn: Joi.string().trim().custom(isbnRule),
  totalCopies: Joi.number().integer().min(0).max(1000),
  availableCopies: Joi.number().integer().min(0).max(1000),
};
const bookCreateSchema = Joi.object({
  ...bookFields,
  title: bookFields.title.required(), author: bookFields.author.required(),
  year: bookFields.year.required(), genre: bookFields.genre.required(),
});
const bookUpdateSchema = Joi.object(bookFields).min(1);
const reviewSchema = Joi.object({
  rating: Joi.number().integer().min(1).max(5).required(),
  text: Joi.string().trim().max(1000).required(),
});
const registerSchema = Joi.object({
  email: Joi.string().trim().lowercase().email({ tlds: { allow: false } }).required(),
  password: Joi.string().min(6).max(72).required(),
  name: Joi.string().trim().min(2).max(60).required(),
});
const loginSchema = Joi.object({
  email: Joi.string().trim().lowercase().required(),
  password: Joi.string().required(),
});
const roleSchema = Joi.object({ role: Joi.string().valid('user', 'admin').required() });
const listQuerySchema = Joi.object({
  author: Joi.string().trim(), genre: Joi.string().trim(), search: Joi.string().trim(),
  year: Joi.number().integer(), yearFrom: Joi.number().integer(), yearTo: Joi.number().integer(),
  available: Joi.boolean(),
  limit: Joi.number().integer().min(1).max(100).default(10),
  page: Joi.number().integer().min(1).default(1),
  sort: Joi.string().pattern(/^-?(id|title|author|year|genre)$/),
});
const recQuerySchema = Joi.object({
  genre: Joi.string().trim().custom(genreRule),
  limit: Joi.number().integer().min(1).max(20).default(5),
});
const exportQuerySchema = Joi.object({ format: Joi.string().valid('json', 'csv').default('json') });

/** Middleware-фабрика: проверяет body/query по схеме Joi, результат кладёт в req.valid[source] */
const validate = (schema, source = 'body') => (req, res, next) => {
  const input = source === 'body' ? (req.body ?? {}) : req[source];
  const { error, value } = schema.validate(input, joiOptions);
  if (error) {
    const details = error.details.map((d) => d.message);
    throw new HttpError(400, `Ошибка валидации: ${details.join('; ')}`, details);
  }
  req.valid = req.valid || {};
  req.valid[source] = value;
  next();
};

// =====================================================================
// 3. АУТЕНТИФИКАЦИЯ (JWT) И РОЛИ
// =====================================================================
function authenticate(req, res, next) {
  const [scheme, token] = (req.get('Authorization') || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new HttpError(401, 'Требуется авторизация: заголовок Authorization: Bearer <токен>');
  }
  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch {
    throw new HttpError(401, 'Недействительный или просроченный токен');
  }
  req.user = payload;                          // { id, email, name, role }
  next();
}
const requireRole = (role) => (req, res, next) => {
  if (req.user.role !== role) throw new HttpError(403, 'Недостаточно прав: нужна роль ' + role);
  next();
};

// =====================================================================
// 4. КЭШ (in-memory, 5 минут) для GET-запросов
// =====================================================================
const cacheStore = new Map();
const clearCache = () => cacheStore.clear();     // вызывается при любом изменении данных

function cacheMiddleware(req, res, next) {
  if (req.method !== 'GET') return next();
  const key = `${req.user.id}:${req.originalUrl}`;  // кэш отдельный для каждого пользователя и URL
  const hit = cacheStore.get(key);
  if (hit && hit.expires > Date.now()) {
    res.set('X-Cache', 'HIT');
    return res.type('json').send(hit.body);
  }
  res.set('X-Cache', 'MISS');
  const originalJson = res.json.bind(res);
  res.json = (body) => {                         // перехватываем res.json, чтобы запомнить ответ
    if (res.statusCode === 200) {
      cacheStore.set(key, { body: JSON.stringify(body), expires: Date.now() + CACHE_TTL_MS });
    }
    return originalJson(body);
  };
  next();
}

// =====================================================================
// Вспомогательные функции для книг
// =====================================================================
const avgRating = (b) => (b.reviews.length
  ? Math.round((b.reviews.reduce((s, r) => s + r.rating, 0) / b.reviews.length) * 10) / 10 : null);
const summary = (b) => {                         // краткий вид книги без текста отзывов
  const { reviews, ...rest } = b;
  return { ...rest, averageRating: avgRating(b), reviewsCount: reviews.length };
};
function findBook(id) {
  const book = books.find((b) => b.id === Number(id));
  if (!book) throw new HttpError(404, 'Книга не найдена');
  return book;
}
const sameBook = (b, title, author) => b.title.toLowerCase() === title.toLowerCase() &&
  b.author.toLowerCase() === author.toLowerCase();

/** Создание книги (общая логика для POST и импорта) */
function createBook(data) {
  if (books.some((b) => sameBook(b, data.title, data.author) || (data.isbn && b.isbn === data.isbn))) {
    throw new HttpError(409, 'Книга с таким названием и автором (или ISBN) уже существует');
  }
  const totalCopies = data.totalCopies ?? 1;
  const availableCopies = data.availableCopies ?? totalCopies;
  if (availableCopies > totalCopies) throw new HttpError(400, 'availableCopies не может быть больше totalCopies');
  const book = {
    id: nextBookId++, isbn: data.isbn || generateIsbn(Math.random), title: data.title, author: data.author,
    year: data.year, genre: data.genre, totalCopies, availableCopies, reviews: [],
  };
  if (data.isbn) usedIsbns.add(data.isbn);
  books.push(book);
  return book;
}

/** Фильтрация -> поиск -> сортировка -> пагинация */
function queryBooks(q) {
  let result = [...books];
  if (q.author) result = result.filter((b) => b.author.toLowerCase().includes(q.author.toLowerCase()));
  if (q.genre) result = result.filter((b) => b.genre === q.genre.toLowerCase());
  if (q.year !== undefined) result = result.filter((b) => b.year === q.year);
  if (q.yearFrom !== undefined) result = result.filter((b) => b.year >= q.yearFrom);
  if (q.yearTo !== undefined) result = result.filter((b) => b.year <= q.yearTo);
  if (q.available !== undefined) result = result.filter((b) => (b.availableCopies > 0) === q.available);
  if (q.search) {
    const s = q.search.toLowerCase();
    result = result.filter((b) => b.title.toLowerCase().includes(s) || b.author.toLowerCase().includes(s));
  }
  if (q.sort) {
    const desc = q.sort.startsWith('-');
    const field = desc ? q.sort.slice(1) : q.sort;
    result.sort((a, b) => {
      const cmp = typeof a[field] === 'string' ? a[field].localeCompare(b[field], 'ru') : a[field] - b[field];
      return desc ? -cmp : cmp;
    });
  }
  const total = result.length;
  return {
    total, page: q.page, limit: q.limit, totalPages: Math.ceil(total / q.limit),
    data: result.slice((q.page - 1) * q.limit, q.page * q.limit).map(summary),
  };
}

// CSV: экранирование и разбор (с поддержкой кавычек и разделителей "," и ";")
const csvEscape = (v) => {
  const s = String(v ?? '');
  return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r?\n/)[0];
  const delim = firstLine.includes(';') && !firstLine.includes(',') ? ';' : ',';
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === delim) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => !(r.length === 1 && r[0].trim() === ''));
}
const CSV_COLUMNS = ['id', 'isbn', 'title', 'author', 'year', 'genre', 'totalCopies', 'availableCopies'];

// =====================================================================
// MIDDLEWARE ПРИЛОЖЕНИЯ
// =====================================================================
const pad = (n) => String(n).padStart(2, '0');
const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
  `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
app.use((req, res, next) => {                    // логирование: [дата] МЕТОД путь статус - мс
  const start = Date.now();
  res.on('finish', () => {
    console.log(`[${fmt(new Date(start))}] ${req.method} ${req.originalUrl} ${res.statusCode} - ${Date.now() - start}ms`);
  });
  next();
});
app.use(compression());
app.use(express.json());

// Swagger-документация (интерактивная): http://localhost:3000/api-docs
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.get('/', (req, res) => res.redirect('/api-docs'));

// =====================================================================
// /auth — регистрация и вход
// =====================================================================
app.post('/auth/register', validate(registerSchema), (req, res) => {
  const { email, password, name } = req.valid.body;
  if (users.some((u) => u.email === email)) throw new HttpError(409, 'Пользователь с таким email уже существует');
  const user = { id: nextUserId++, email, name, passwordHash: bcrypt.hashSync(password, 10), role: 'user' };
  users.push(user);
  res.status(201).json({
    message: 'Регистрация прошла успешно',
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
  });
});

app.post('/auth/login', validate(loginSchema), (req, res) => {
  const { email, password } = req.valid.body;
  const user = users.find((u) => u.email === email);
  if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
    throw new HttpError(401, 'Неверный email или пароль');
  }
  const token = jwt.sign({ id: user.id, email: user.email, name: user.name, role: user.role }, JWT_SECRET, { expiresIn: '1h' });
  res.json({ token, expiresIn: '1h', user: { id: user.id, email: user.email, name: user.name, role: user.role } });
});

// =====================================================================
// /api/books — защищено JWT
// ВАЖНО: статические маршруты (/export, /import, /recommendations, /available) стоят ДО /:id
// =====================================================================
const booksRouter = express.Router();
booksRouter.use(cacheMiddleware);

// GET /api/books — фильтры, пагинация, сортировка, поиск
booksRouter.get('/', validate(listQuerySchema, 'query'), (req, res) => {
  const q = req.valid.query;
  if (q.yearFrom !== undefined && q.yearTo !== undefined && q.yearFrom > q.yearTo) {
    throw new HttpError(400, 'yearFrom не может быть больше yearTo');
  }
  res.json(queryBooks(q));
});

// GET /api/books/export?format=json|csv
booksRouter.get('/export', validate(exportQuerySchema, 'query'), (req, res) => {
  const { format } = req.valid.query;
  const list = books.map((b) => Object.fromEntries(CSV_COLUMNS.map((c) => [c, b[c]])));
  if (format === 'json') return res.json(list);
  const csv = [CSV_COLUMNS.join(','), ...list.map((b) => CSV_COLUMNS.map((c) => csvEscape(b[c])).join(','))].join('\n');
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="books.csv"');
  res.send('\uFEFF' + csv);                       // BOM — чтобы Excel корректно открыл кириллицу
});

// POST /api/books/import — импорт из CSV (только администратор). Тело запроса — текст CSV
booksRouter.post('/import', requireRole('admin'),
  express.text({ type: ['text/csv', 'text/plain', 'application/octet-stream'], limit: '2mb' }),
  (req, res) => {
    if (typeof req.body !== 'string' || req.body.trim() === '') {
      throw new HttpError(400, 'Передайте CSV в теле запроса (Content-Type: text/csv)');
    }
    const rows = parseCsv(req.body);
    if (rows.length < 2) throw new HttpError(400, 'В CSV должна быть строка заголовков и хотя бы одна строка данных');
    const header = rows[0].map((h) => h.trim());
    const imported = [];
    const skipped = [];

    rows.slice(1).forEach((cells, i) => {
      const line = i + 2;                         // номер строки в файле (1 — заголовок)
      const obj = {};
      header.forEach((h, idx) => {
        if (CSV_COLUMNS.includes(h) && h !== 'id' && cells[idx] !== undefined && cells[idx].trim() !== '') obj[h] = cells[idx].trim();
      });
      const { error, value } = bookCreateSchema.validate(obj, joiOptions);
      if (error) return skipped.push({ line, reason: error.details.map((d) => d.message).join('; ') });
      try {
        imported.push(createBook(value).id);
      } catch (e) {
        skipped.push({ line, reason: e.message });
      }
    });
    clearCache();
    res.json({ imported: imported.length, importedIds: imported, skipped });
  });

// GET /api/books/recommendations?genre=роман — рекомендации на основе жанра
booksRouter.get('/recommendations', validate(recQuerySchema, 'query'), (req, res) => {
  const { genre, limit } = req.valid.query;
  const myReviewed = (b) => b.reviews.some((r) => r.userId === req.user.id);
  let genres = null;
  let basis = 'самые высоко оценённые книги';
  if (genre) {
    genres = [genre.toLowerCase()];
    basis = `жанр из запроса: ${genres[0]}`;
  } else {
    // иначе берём жанры книг, которым пользователь поставил оценку 4-5
    const liked = books.filter((b) => b.reviews.some((r) => r.userId === req.user.id && r.rating >= 4)).map((b) => b.genre);
    if (liked.length) {
      genres = [...new Set(liked)];
      basis = `ваши отзывы (жанры: ${genres.join(', ')})`;
    }
  }
  const pool = books.filter((b) => (!genres || genres.includes(b.genre)) && !myReviewed(b));
  pool.sort((a, b) => (avgRating(b) ?? 0) - (avgRating(a) ?? 0) || b.reviews.length - a.reviews.length || b.year - a.year);
  res.json({ basis, total: pool.length, data: pool.slice(0, limit).map(summary) });
});

// GET /api/books/available — книги, которые сейчас есть в наличии
booksRouter.get('/available', validate(listQuerySchema, 'query'), (req, res) => {
  res.json(queryBooks({ ...req.valid.query, available: true }));
});

// GET /api/books/:id — книга с отзывами
booksRouter.get('/:id', (req, res) => {
  const book = findBook(req.params.id);
  res.json({ ...book, averageRating: avgRating(book) });
});

// POST /api/books — только администратор
booksRouter.post('/', requireRole('admin'), validate(bookCreateSchema), (req, res) => {
  const book = createBook(req.valid.body);
  clearCache();
  res.status(201).json(summary(book));
});

// PUT /api/books/:id — обновление (только администратор)
booksRouter.put('/:id', requireRole('admin'), validate(bookUpdateSchema), (req, res) => {
  const book = findBook(req.params.id);
  const data = req.valid.body;
  const title = data.title ?? book.title;
  const author = data.author ?? book.author;
  if (books.some((b) => b.id !== book.id && (sameBook(b, title, author) || (data.isbn && b.isbn === data.isbn)))) {
    throw new HttpError(409, 'Книга с таким названием и автором (или ISBN) уже существует');
  }
  const total = data.totalCopies ?? book.totalCopies;
  const available = data.availableCopies ?? Math.min(book.availableCopies, total);
  if (available > total) throw new HttpError(400, 'availableCopies не может быть больше totalCopies');
  Object.assign(book, data, { totalCopies: total, availableCopies: available });
  if (data.isbn) usedIsbns.add(data.isbn);
  clearCache();
  res.json(summary(book));
});

// DELETE /api/books/:id — только администратор
booksRouter.delete('/:id', requireRole('admin'), (req, res) => {
  const book = findBook(req.params.id);
  books.splice(books.indexOf(book), 1);
  clearCache();
  res.json({ message: 'Книга успешно удалена' });
});

// POST /api/books/:id/reviews — отзыв может оставить любой авторизованный пользователь
booksRouter.post('/:id/reviews', validate(reviewSchema), (req, res) => {
  const book = findBook(req.params.id);
  const review = {
    id: nextReviewId++, userId: req.user.id, userName: req.user.name,
    rating: req.valid.body.rating, text: req.valid.body.text, createdAt: new Date().toISOString(),
  };
  book.reviews.push(review);
  clearCache();
  res.status(201).json({ review, averageRating: avgRating(book) });
});

app.use('/api/books', authenticate, booksRouter);

// =====================================================================
// /api/admin — только администраторы
// =====================================================================
const adminRouter = express.Router();
adminRouter.get('/users', (req, res) => {
  res.json(users.map(({ passwordHash, ...u }) => u));
});
adminRouter.put('/users/:id/role', validate(roleSchema), (req, res) => {
  const user = users.find((u) => u.id === Number(req.params.id));
  if (!user) throw new HttpError(404, 'Пользователь не найден');
  user.role = req.valid.body.role;
  const { passwordHash, ...safe } = user;
  res.json(safe);
});
app.use('/api/admin', authenticate, requireRole('admin'), adminRouter);

// =====================================================================
// 404 и обработчик ошибок
// =====================================================================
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
  if (status === 500) console.error('Ошибка:', err);
  const body = { error: message, status };
  if (err.details) body.details = err.details;
  res.status(status).json(body);
});

app.listen(PORT, () => {
  console.log(`🚀 Сервер запущен на http://localhost:${PORT}`);
  console.log(`📚 Книг сгенерировано: ${books.length} (группа ${BASE_GROUP})`);
  console.log(`📖 Документация: http://localhost:${PORT}/api-docs`);
  console.log('👤 Админ: admin@lab16.local / admin123');
});
