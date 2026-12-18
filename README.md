# ЛР24. REST API для пользователей: MongoDB + Koa.js (группа ББМО-01-23)

Полный цикл разработки REST API: от простого CRUD до production-ready сервиса с JWT,
Swagger, тестами, Docker и CI/CD.

## Требования
- Node.js 18+
- MongoDB 6+ (в работах использован сервер MongoDB 9.0)

## Подготовка
1. Запустить MongoDB (`mongod --replSet rs0` для транзакций, `npm run mongo:init` в ЛР23).
2. `cp .env.example .env` и заполнить значения.
3. `npm install`

## Задания
| № | Что делает | Запуск |
|---|---|---|
| 1 | Базовый REST API: CRUD пользователей, валидация, обработка ошибок, X-Group | `npm run task1` |
| 2 | MVC: модели / сервисы / контроллеры, middleware (db, error, logger, Joi) | `npm run task2` |
| 3 | Пагинация, фильтрация, сортировка, поиск, статистика, экспорт CSV | `npm run task3` |
| 4 | JWT-аутентификация, роли, bcrypt, Helmet, CORS, rate limiting | `npm run task4` |
| 5 | Production-ready: Swagger, метрики, WebSocket, soft delete, импорт/экспорт, тесты, Docker, CI | `npm start` |

Подробности по заданию 5: [`task5/docs/README.md`](task5/docs/README.md).

## Пользовательские данные
- `name` — обязательно, 2–100 символов
- `email` — обязательно, уникально, формат email
- `group_name` — обязательно, формат `ББМО-XX-XX`
- `age` — целое 16–100
- `course` — целое 1–4

## Тесты
```bash
npm test              # юнит-тесты
npm run test:coverage # покрытие (порог 80% для сервисов и схем)
```

## Скриншоты
Результаты выполнения лежат в `screenshots/` (сняты с реальных запусков там, где это возможно без БД).
