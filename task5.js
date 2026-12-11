/**
 * Задание 5. Полноценное REST API студентов:
 * генерация 50 студентов, пагинация, сортировка, поиск, валидация.
 * Запуск: node task5.js
 *
 * Пример: GET /students?limit=10&offset=0&sort=name&search=Ан
 */
const Koa = require('koa');
const Router = require('@koa/router');
const bodyParser = require('koa-bodyparser');

const app = new Koa();
const router = new Router({ prefix: '/students' });
const PORT = 3000;

// ===================== Генерация данных =====================
const maleNames = ['Александр', 'Алексей', 'Андрей', 'Антон', 'Артём', 'Дмитрий',
                   'Иван', 'Максим', 'Михаил', 'Сергей', 'Николай', 'Анатолий'];
const femaleNames = ['Анна', 'Алёна', 'Александра', 'Екатерина', 'Мария', 'Ольга',
                     'Наталья', 'Елена', 'Дарья', 'Анастасия', 'Софья', 'Виктория'];
const maleSurnames = ['Иванов', 'Петров', 'Сидоров', 'Смирнов', 'Кузнецов',
                      'Попов', 'Соколов', 'Лебедев', 'Козлов', 'Новиков'];
const femaleSurnames = maleSurnames.map((s) => s + 'а'); // женские формы фамилий

// Группы строим на основе базовой ББМО-01-23: меняем номер группы и год набора
const BASE_GROUP = 'ББМО-01-23';
const [prefix, baseNum, baseYear] = BASE_GROUP.split('-');
const groups = [];
for (let dy = -1; dy <= 2; dy++) {                       // годы 22, 23, 24, 25
  for (const num of [Number(baseNum), Number(baseNum) + 1]) {
    const yy = Number(baseYear) + dy;
    groups.push(`${prefix}-${String(num).padStart(2, '0')}-${yy}`);
  }
}

/** Курс по году набора: 25 -> 1, 24 -> 2, 23 -> 3, 22 -> 4 */
function courseByGroup(group) {
  const yy = Number(group.split('-')[2]);
  return Math.min(4, Math.max(1, 26 - yy));
}

const rnd = (arr) => arr[Math.floor(Math.random() * arr.length)];

const students = [];
let nextId = 1;
for (let i = 0; i < 50; i++) {
  const female = Math.random() < 0.5;
  const name = female
    ? `${rnd(femaleSurnames)} ${rnd(femaleNames)}`
    : `${rnd(maleSurnames)} ${rnd(maleNames)}`;
  const group = rnd(groups);
  students.push({ id: nextId++, name, group, course: courseByGroup(group) });
}

// ===================== Валидация =====================
const GROUP_RE = /^[А-ЯЁ]{4}-\d{2}-\d{2}$/;

/** partial = true для PUT. Возвращает текст ошибки или null */
function validate(body, partial = false) {
  if (!body || typeof body !== 'object') return 'Тело запроса должно быть JSON';
  const { name, group, course } = body;
  if (!partial || name !== undefined) {
    if (typeof name !== 'string' || name.trim() === '') return 'Поле name обязательно';
  }
  if (!partial || group !== undefined) {
    if (typeof group !== 'string' || !GROUP_RE.test(group)) return 'Некорректное поле group (пример: ББМО-01-23)';
  }
  if (!partial || course !== undefined) {
    if (!Number.isInteger(course) || course < 1 || course > 4) return 'Поле course: целое число от 1 до 4';
  }
  return null;
}

function findStudent(ctx) {
  const s = students.find((x) => x.id === Number(ctx.params.id));
  if (!s) ctx.throw(404, 'Студент не найден');
  return s;
}

// ===================== Маршруты =====================

// GET /students?limit=&offset=&sort=&search=
router.get('/', (ctx) => {
  let { limit, offset, sort, search } = ctx.query;

  // Параметры пагинации: по умолчанию limit=10, offset=0
  limit = limit === undefined ? 10 : Number(limit);
  offset = offset === undefined ? 0 : Number(offset);
  if (!Number.isInteger(limit) || limit < 1 || !Number.isInteger(offset) || offset < 0) {
    ctx.throw(400, 'limit должен быть целым >= 1, offset — целым >= 0');
  }

  let result = [...students]; // копия, чтобы сортировка не меняла исходный массив

  // 1) Поиск по части имени (регистронезависимый)
  if (search) {
    const q = search.toLowerCase();
    result = result.filter((s) => s.name.toLowerCase().includes(q));
  }

  // 2) Сортировка: name, -name, course, -course (минус = по убыванию)
  if (sort) {
    const desc = sort.startsWith('-');
    const field = desc ? sort.slice(1) : sort;
    if (!['name', 'course', 'group', 'id'].includes(field)) {
      ctx.throw(400, 'Недопустимое поле сортировки (name, course, group, id)');
    }
    result.sort((a, b) => {
      const cmp = typeof a[field] === 'string'
        ? a[field].localeCompare(b[field], 'ru')
        : a[field] - b[field];
      return desc ? -cmp : cmp;
    });
  }

  // 3) Общее количество — после поиска, но до нарезки страницы
  const total = result.length;

  // 4) Пагинация
  ctx.body = { total, limit, offset, data: result.slice(offset, offset + limit) };
});

router.get('/:id', (ctx) => {
  ctx.body = findStudent(ctx);
});

router.post('/', (ctx) => {
  const body = ctx.request.body;
  const err = validate(body);
  if (err) ctx.throw(400, err);

  const s = { id: nextId++, name: body.name.trim(), group: body.group, course: body.course };
  students.push(s);
  ctx.status = 201;
  ctx.body = s;
});

router.put('/:id', (ctx) => {
  const s = findStudent(ctx);
  const body = ctx.request.body;
  const err = validate(body, true);
  if (err) ctx.throw(400, err);

  if (body.name !== undefined) s.name = body.name.trim();
  if (body.group !== undefined) s.group = body.group;
  if (body.course !== undefined) s.course = body.course;
  ctx.body = s;
});

router.delete('/:id', (ctx) => {
  const s = findStudent(ctx);
  students.splice(students.indexOf(s), 1);
  ctx.body = { message: 'Студент удалён' };
});

// ===================== Middleware =====================
app.use(async (ctx, next) => {                    // логгер
  const start = Date.now();
  await next();
  console.log(`${ctx.method} ${decodeURIComponent(ctx.url)} - ${Date.now() - start}ms`);
});
app.use(async (ctx, next) => {                    // обработчик ошибок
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

app.listen(PORT, () => {
  console.log(`🚀 Сервер запущен на http://localhost:${PORT} (студентов: ${students.length})`);
});
