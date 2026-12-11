# Лабораторная работа №16 — Express.js

Студент: Лискович Егор Вадимович (группа 478)
Группа из условия заданий: ББМО-01-23

## Установка и запуск
```bash
cd lab16
npm install
node task1.js   # или task2.js ... task5.js (порт 3000, запускать по одному)
```

| Файл | Задание |
|---|---|
| task1.js | Страницы `/`, `/about`, `/contacts` |
| task2.js | REST API книг `/api/books` (CRUD, поиск по автору, 400/404) |
| task3.js | Middleware: логгер, сжатие, rate limit (100/мин), ошибки, `/error`, `/async-error` |
| task4.js | Фильтры, пагинация, сортировка, поиск, `/stats`, дубликаты, лог в operations.log |
| task5.js + swagger5.js | JWT, роли, Joi, кэш 5 мин, CSV экспорт/импорт, 100 книг, Swagger `/api-docs` |

Задание 5: администратор `admin@lab16.local` / `admin123`.
Демонстрация лимита в задании 3: `RATE_LIMIT=5 node task3.js`.
