/**
 * OpenAPI (Swagger) спецификация для задания 5.
 * Отображается интерактивно по адресу /api-docs (swagger-ui-express).
 */
const bearer = [{ bearerAuth: [] }];
const json = (schema) => ({ 'application/json': { schema } });
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const err = (description) => ({ description, content: json(ref('Error')) });
const idParam = { name: 'id', in: 'path', required: true, schema: { type: 'integer' }, description: 'ID книги', example: 1 };
const q = (name, type, description, extra = {}) => ({ name, in: 'query', required: false, description, schema: { type, ...extra } });

const listParams = [
  q('author', 'string', 'Фильтр по автору (часть фамилии)', { example: 'Громов' }),
  q('genre', 'string', 'Фильтр по жанру', { enum: ['роман', 'фантастика', 'детектив', 'фэнтези', 'история', 'научпоп', 'поэзия', 'приключения'] }),
  q('year', 'integer', 'Точный год издания', { example: 1999 }),
  q('yearFrom', 'integer', 'Год издания от', { example: 1980 }),
  q('yearTo', 'integer', 'Год издания до', { example: 2000 }),
  q('search', 'string', 'Поиск по названию или автору', { example: 'тихий' }),
  q('available', 'boolean', 'true — только книги в наличии'),
  q('sort', 'string', 'Сортировка: title, -year, author, genre, id (минус = по убыванию)', { example: '-year' }),
  q('limit', 'integer', 'Записей на странице (1–100)', { default: 10 }),
  q('page', 'integer', 'Номер страницы', { default: 1 }),
];

const pagedBooks = {
  type: 'object',
  properties: {
    total: { type: 'integer' }, page: { type: 'integer' }, limit: { type: 'integer' },
    totalPages: { type: 'integer' }, data: { type: 'array', items: ref('BookSummary') },
  },
};

module.exports = {
  openapi: '3.0.0',
  info: {
    title: 'Library API (ЛР №16)',
    version: '1.0.0',
    description: 'REST API библиотеки на Express.js. Чтобы вызывать защищённые методы: выполните POST /auth/login '
      + '(админ: admin@lab16.local / admin123), скопируйте token и нажмите «Authorize».',
  },
  servers: [{ url: '/' }],
  tags: [
    { name: 'Auth', description: 'Регистрация и вход' },
    { name: 'Books', description: 'Книги (нужен JWT)' },
    { name: 'Admin', description: 'Только для администраторов' },
  ],
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    schemas: {
      Error: {
        type: 'object',
        properties: { error: { type: 'string', example: 'Книга не найдена' }, status: { type: 'integer', example: 404 } },
      },
      BookInput: {
        type: 'object',
        required: ['title', 'author', 'year', 'genre'],
        properties: {
          title: { type: 'string', example: 'Тихий дом' },
          author: { type: 'string', example: 'Громов А.' },
          year: { type: 'integer', example: 1999, description: 'Целое от 1000 до текущего года' },
          genre: { type: 'string', example: 'роман', description: 'роман, фантастика, детектив, фэнтези, история, научпоп, поэзия, приключения' },
          isbn: { type: 'string', example: '9785000000007', description: 'ISBN-13 с верной контрольной цифрой (если не указан — генерируется)' },
          totalCopies: { type: 'integer', example: 3 },
          availableCopies: { type: 'integer', example: 2 },
        },
      },
      BookSummary: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, isbn: { type: 'string' }, title: { type: 'string' }, author: { type: 'string' },
          year: { type: 'integer' }, genre: { type: 'string' }, totalCopies: { type: 'integer' },
          availableCopies: { type: 'integer' }, averageRating: { type: 'number', nullable: true }, reviewsCount: { type: 'integer' },
        },
      },
      Review: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, userId: { type: 'integer', nullable: true }, userName: { type: 'string' },
          rating: { type: 'integer', minimum: 1, maximum: 5 }, text: { type: 'string' }, createdAt: { type: 'string', format: 'date-time' },
        },
      },
      BookDetails: {
        allOf: [ref('BookSummary'), { type: 'object', properties: { reviews: { type: 'array', items: ref('Review') } } }],
      },
    },
  },
  paths: {
    '/auth/register': {
      post: {
        tags: ['Auth'], summary: 'Регистрация пользователя',
        requestBody: {
          required: true,
          content: json({
            type: 'object', required: ['email', 'password', 'name'],
            properties: { email: { type: 'string', example: 'egor@example.com' }, password: { type: 'string', example: 'secret123' }, name: { type: 'string', example: 'Егор' } },
          }),
        },
        responses: { 201: { description: 'Пользователь зарегистрирован' }, 400: err('Ошибка валидации'), 409: err('Email уже занят') },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'], summary: 'Вход, возвращает JWT-токен',
        requestBody: {
          required: true,
          content: json({
            type: 'object', required: ['email', 'password'],
            properties: { email: { type: 'string', example: 'admin@lab16.local' }, password: { type: 'string', example: 'admin123' } },
          }),
        },
        responses: {
          200: { description: 'Токен', content: json({ type: 'object', properties: { token: { type: 'string' }, expiresIn: { type: 'string' } } }) },
          401: err('Неверный email или пароль'),
        },
      },
    },
    '/api/books': {
      get: {
        tags: ['Books'], summary: 'Список книг: фильтрация, пагинация, сортировка, поиск (кэш 5 мин)',
        security: bearer, parameters: listParams,
        responses: { 200: { description: 'Страница книг', content: json(pagedBooks) }, 400: err('Неверные параметры'), 401: err('Нет токена') },
      },
      post: {
        tags: ['Books'], summary: 'Добавить книгу (только admin)', security: bearer,
        requestBody: { required: true, content: json(ref('BookInput')) },
        responses: { 201: { description: 'Книга создана', content: json(ref('BookSummary')) }, 400: err('Ошибка валидации'), 401: err('Нет токена'), 403: err('Не администратор'), 409: err('Дубликат') },
      },
    },
    '/api/books/export': {
      get: {
        tags: ['Books'], summary: 'Экспорт всех книг в JSON или CSV', security: bearer,
        parameters: [q('format', 'string', 'Формат', { enum: ['json', 'csv'], default: 'json' })],
        responses: { 200: { description: 'Файл/массив книг' }, 401: err('Нет токена') },
      },
    },
    '/api/books/import': {
      post: {
        tags: ['Books'], summary: 'Импорт книг из CSV (только admin)',
        description: 'Тело запроса — текст CSV. Первая строка — заголовки: title,author,year,genre,isbn,totalCopies,availableCopies (isbn и счётчики необязательны).',
        security: bearer,
        requestBody: {
          required: true,
          content: { 'text/csv': { schema: { type: 'string', example: 'title,author,year,genre\nНовая книга,Тестов Т.,2020,роман' } } },
        },
        responses: { 200: { description: 'Результат импорта: imported, importedIds, skipped' }, 400: err('Пустой/неверный CSV'), 401: err('Нет токена'), 403: err('Не администратор') },
      },
    },
    '/api/books/recommendations': {
      get: {
        tags: ['Books'], summary: 'Рекомендации на основе жанра', security: bearer,
        description: 'Если genre не указан, жанры берутся из книг, которым вы поставили оценку 4–5.',
        parameters: [q('genre', 'string', 'Жанр', { example: 'фантастика' }), q('limit', 'integer', 'Сколько книг вернуть (1–20)', { default: 5 })],
        responses: { 200: { description: 'Рекомендованные книги' }, 400: err('Неверные параметры'), 401: err('Нет токена') },
      },
    },
    '/api/books/available': {
      get: {
        tags: ['Books'], summary: 'Книги в наличии (availableCopies > 0)', security: bearer,
        parameters: listParams.filter((p) => p.name !== 'available'),
        responses: { 200: { description: 'Страница книг', content: json(pagedBooks) }, 401: err('Нет токена') },
      },
    },
    '/api/books/{id}': {
      get: {
        tags: ['Books'], summary: 'Книга с отзывами читателей', security: bearer, parameters: [idParam],
        responses: { 200: { description: 'Книга', content: json(ref('BookDetails')) }, 401: err('Нет токена'), 404: err('Книга не найдена') },
      },
      put: {
        tags: ['Books'], summary: 'Обновить книгу (только admin)', security: bearer, parameters: [idParam],
        requestBody: { required: true, content: json({ type: 'object', properties: { title: { type: 'string' }, year: { type: 'integer' }, genre: { type: 'string' }, availableCopies: { type: 'integer' } }, example: { title: 'Новое название', year: 2024 } }) },
        responses: { 200: { description: 'Обновлённая книга', content: json(ref('BookSummary')) }, 400: err('Ошибка валидации'), 403: err('Не администратор'), 404: err('Книга не найдена'), 409: err('Дубликат') },
      },
      delete: {
        tags: ['Books'], summary: 'Удалить книгу (только admin)', security: bearer, parameters: [idParam],
        responses: { 200: { description: 'Удалена' }, 403: err('Не администратор'), 404: err('Книга не найдена') },
      },
    },
    '/api/books/{id}/reviews': {
      post: {
        tags: ['Books'], summary: 'Добавить отзыв к книге', security: bearer, parameters: [idParam],
        requestBody: {
          required: true,
          content: json({ type: 'object', required: ['rating', 'text'], properties: { rating: { type: 'integer', minimum: 1, maximum: 5, example: 5 }, text: { type: 'string', example: 'Отличная книга!' } } }),
        },
        responses: { 201: { description: 'Отзыв добавлен' }, 400: err('Ошибка валидации'), 404: err('Книга не найдена') },
      },
    },
    '/api/admin/users': {
      get: {
        tags: ['Admin'], summary: 'Список пользователей (только admin)', security: bearer,
        responses: { 200: { description: 'Пользователи без паролей' }, 401: err('Нет токена'), 403: err('Не администратор') },
      },
    },
    '/api/admin/users/{id}/role': {
      put: {
        tags: ['Admin'], summary: 'Изменить роль пользователя (только admin)', security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' }, example: 2 }],
        requestBody: { required: true, content: json({ type: 'object', required: ['role'], properties: { role: { type: 'string', enum: ['user', 'admin'] } } }) },
        responses: { 200: { description: 'Пользователь обновлён' }, 403: err('Не администратор'), 404: err('Пользователь не найден') },
      },
    },
  },
};
