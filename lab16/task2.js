/**
 * Задание 2. REST API книг (CRUD) на Express.js
 * Запуск: node task2.js
 */
const express = require('express');

const app = express();
const PORT = 3000;
const CURRENT_YEAR = new Date().getFullYear();

/** Ошибка с HTTP-статусом (её подхватит обработчик ошибок) */
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// "База данных" в памяти
const books = [
  { id: 1, title: 'Война и мир', author: 'Толстой', year: 1869 },
  { id: 2, title: 'Анна Каренина', author: 'Толстой', year: 1877 },
  { id: 3, title: 'Преступление и наказание', author: 'Достоевский', year: 1866 },
  { id: 4, title: 'Мастер и Маргарита', author: 'Булгаков', year: 1967 },
];
let nextId = 5; // счётчик гарантирует уникальные ID

/**
 * Валидация тела запроса.
 * partial = true (для PUT): достаточно передать любые из полей, но они должны быть корректными.
 * Возвращает текст ошибки или null.
 */
function validateBook(body, partial = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return 'Тело запроса должно быть JSON-объектом';
  }
  const { title, author, year } = body;

  if (partial && title === undefined && author === undefined && year === undefined) {
    return 'Передайте хотя бы одно поле: title, author, year';
  }
  if (!partial || title !== undefined) {
    if (typeof title !== 'string' || title.trim() === '') return 'Поле title обязательно (непустая строка)';
  }
  if (!partial || author !== undefined) {
    if (typeof author !== 'string' || author.trim() === '') return 'Поле author обязательно (непустая строка)';
  }
  if (!partial || year !== undefined) {
    if (!Number.isInteger(year) || year < 1000 || year > CURRENT_YEAR) {
      return `Поле year обязательно: целое число от 1000 до ${CURRENT_YEAR}`;
    }
  }
  return null;
}

/** Поиск книги по :id, иначе 404 */
function findBook(id) {
  const book = books.find((b) => b.id === Number(id));
  if (!book) throw new HttpError(404, 'Книга не найдена');
  return book;
}

app.use(express.json()); // разбор JSON-тела (req.body)

// GET /api/books — список всех книг
app.get('/api/books', (req, res) => {
  res.json(books);
});

// GET /api/books/search?author=Толстой — поиск по автору.
// ВАЖНО: маршрут должен идти ДО /api/books/:id, иначе "search" будет принят за id
app.get('/api/books/search', (req, res) => {
  const { author } = req.query;
  if (!author) throw new HttpError(400, 'Укажите параметр author');
  const q = String(author).toLowerCase();
  res.json(books.filter((b) => b.author.toLowerCase().includes(q)));
});

// GET /api/books/:id — одна книга
app.get('/api/books/:id', (req, res) => {
  res.json(findBook(req.params.id));
});

// POST /api/books — добавление
app.post('/api/books', (req, res) => {
  const body = req.body ?? {};
  const err = validateBook(body);
  if (err) throw new HttpError(400, err);

  const book = { id: nextId++, title: body.title.trim(), author: body.author.trim(), year: body.year };
  books.push(book);
  res.status(201).json(book);
});

// PUT /api/books/:id — обновление (можно передавать только изменяемые поля)
app.put('/api/books/:id', (req, res) => {
  const book = findBook(req.params.id);          // 404, если нет
  const body = req.body ?? {};
  const err = validateBook(body, true);
  if (err) throw new HttpError(400, err);

  if (body.title !== undefined) book.title = body.title.trim();
  if (body.author !== undefined) book.author = body.author.trim();
  if (body.year !== undefined) book.year = body.year;
  res.json(book);
});

// DELETE /api/books/:id — удаление
app.delete('/api/books/:id', (req, res) => {
  const book = findBook(req.params.id);
  books.splice(books.indexOf(book), 1);
  res.json({ message: 'Книга успешно удалена' });
});

// Неизвестный маршрут -> 404
app.use((req, res) => {
  res.status(404).json({ error: 'Маршрут не найден', status: 404 });
});

// Централизованный обработчик ошибок (4 аргумента — признак error-middleware)
app.use((err, req, res, next) => {
  let status = err.status || 500;
  let message = status === 500 ? 'Внутренняя ошибка сервера' : err.message;
  if (err.type === 'entity.parse.failed') {      // некорректный JSON
    status = 400;
    message = 'Некорректный JSON в теле запроса';
  }
  res.status(status).json({ error: message, status });
});

app.listen(PORT, () => console.log(`🚀 Сервер запущен на http://localhost:${PORT}`));
