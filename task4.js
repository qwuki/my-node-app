/**
 * Задание 4. API студентов: параметры URL, query, CRUD, валидация
 * Запуск: node task4.js
 */
const Koa = require('koa');
const Router = require('@koa/router');
const bodyParser = require('koa-bodyparser');

const app = new Koa();
const router = new Router({ prefix: '/students' });
const PORT = 3000;

const students = [
  { id: 1, name: 'Анна', group: 'ББМО-01-23', course: 2 },
  { id: 2, name: 'Алексей', group: 'ББМО-01-23', course: 2 },
  { id: 3, name: 'Мария', group: 'ББМО-02-23', course: 2 },
];
let nextId = 4;

// Формат группы: 4 буквы - 2 цифры - 2 цифры (ББМО-01-23)
const GROUP_RE = /^[А-ЯЁ]{4}-\d{2}-\d{2}$/;

/** Вычисление по номеру группы: последние две цифры = год поступления */
function admissionYear(group) {
  return 2000 + Number(group.split('-')[2]);
}

/**
 * Валидация данных.
 * partial = true (для PUT): поля необязательны, но если переданы — должны быть корректны.
 * Возвращает текст ошибки или null.
 */
function validate(body, partial = false) {
  if (!body || typeof body !== 'object') return 'Тело запроса должно быть JSON';
  const { name, group, course } = body;

  if (!partial || name !== undefined) {
    if (typeof name !== 'string' || name.trim() === '') return 'Поле name обязательно';
  }
  if (!partial || group !== undefined) {
    if (typeof group !== 'string' || !GROUP_RE.test(group)) {
      return 'Поле group обязательно, формат: ББМО-01-23';
    }
  }
  if (!partial || course !== undefined) {
    if (!Number.isInteger(course) || course < 1 || course > 4) {
      return 'Поле course обязательно: целое число от 1 до 4';
    }
  }
  return null;
}

/** Поиск студента по :id, иначе 404 */
function findStudent(ctx) {
  const student = students.find((s) => s.id === Number(ctx.params.id));
  if (!student) ctx.throw(404, 'Студент не найден');
  return student;
}

// GET /students и GET /students?group=ББМО-01-23
router.get('/', (ctx) => {
  const { group } = ctx.query;
  // Нет совпадений -> filter вернёт пустой массив, как требует задание
  ctx.body = group ? students.filter((s) => s.group === group) : students;
});

// GET /students/:id
router.get('/:id', (ctx) => {
  const student = findStudent(ctx);
  ctx.body = { ...student, admissionYear: admissionYear(student.group) };
});

// POST /students
router.post('/', (ctx) => {
  const body = ctx.request.body;
  const err = validate(body);
  if (err) ctx.throw(400, err);

  const student = { id: nextId++, name: body.name.trim(), group: body.group, course: body.course };
  students.push(student);
  ctx.status = 201;
  ctx.body = student;
});

// PUT /students/:id
router.put('/:id', (ctx) => {
  const student = findStudent(ctx);
  const body = ctx.request.body;
  const err = validate(body, true);
  if (err) ctx.throw(400, err);

  if (body.name !== undefined) student.name = body.name.trim();
  if (body.group !== undefined) student.group = body.group;
  if (body.course !== undefined) student.course = body.course;
  ctx.body = student;
});

// DELETE /students/:id
router.delete('/:id', (ctx) => {
  const student = findStudent(ctx);
  students.splice(students.indexOf(student), 1);
  ctx.body = { message: 'Студент удалён' };
});

// Ошибки -> JSON
app.use(async (ctx, next) => {
  try {
    await next();
  } catch (err) {
    ctx.status = err.status || 500;
    ctx.body = { error: err.status ? err.message : 'Внутренняя ошибка сервера', status: ctx.status };
  }
});
app.use(bodyParser());
app.use(router.routes());
app.use(router.allowedMethods());

app.listen(PORT, () => console.log(`🚀 Сервер запущен на http://localhost:${PORT}`));
