# ЛР24 · Задание 5 — production-ready REST API

Полноценный сервис для работы с пользователями: MongoDB + Koa.js, Swagger, метрики,
WebSocket-уведомления, soft delete, импорт/экспорт, тесты, Docker и CI.

## Структура
```
task5/
├── src/
│   ├── app.js              # Koa-приложение (createApp) + запуск
│   ├── db.js               # подключение к MongoDB
│   ├── config/             # (корневой config.js)
│   ├── models/user.js      # доступ к MongoDB, soft delete, индексы
│   ├── services/           # userService, authService, cache, metrics, logger, notifications
│   ├── controllers/        # HTTP-слой
│   ├── middleware/         # db, error, logger, validation, auth, nosql, cache, metrics
│   ├── routes/             # users, auth, admin, system
│   ├── schemas/user.js     # Joi-схемы
│   ├── docs/swagger.js     # OpenAPI-спецификация
│   └── ws/index.js         # WebSocket-сервер
├── migrations/             # миграции MongoDB (001_init_users, 002_seed_admin)
├── scripts/                # migrate.js, seed.js
├── tests/                  # unit, integration, e2e (Jest + supertest)
├── docker/                 # Dockerfile (multi-stage, alpine) + docker-compose
└── .github/workflows/ci.yml # CI/CD
```

## Запуск
```bash
npm install
npm run migrate      # коллекция users, индексы, admin@example.com / admin123
npm run seed         # 100 тестовых пользователей (student123)
npm start
```
- API: http://localhost:3000/api/users
- Swagger UI: http://localhost:3000/api-docs
- Метрики: http://localhost:3000/metrics
- Health: http://localhost:3000/health, readiness: /ready
- WebSocket: ws://localhost:3001 (события created/updated/deleted)

## Эндпоинты
| Метод | Путь | Доступ |
|---|---|---|
| GET | /api/users?page&limit&sort&group_name&course&age_min&age_max | публичный |
| GET | /api/users/search?q= | публичный |
| GET | /api/users/stats | публичный |
| GET | /api/users/export?format=csv\|json | публичный |
| GET | /api/users/:id | публичный |
| POST | /api/users | JWT |
| PUT | /api/users/:id | JWT (admin или владелец) |
| DELETE | /api/users/:id | JWT (admin или владелец), soft delete |
| POST | /api/users/:id/restore | admin |
| POST | /api/users/import | admin |
| POST | /api/auth/register \| login \| refresh \| logout | публичный |
| GET | /api/admin/users | admin |
| GET | /health \| /ready \| /metrics \| /cache/stats | публичный |

## Тесты
```bash
npm test                 # юнит-тесты (БД не нужна)
npm run test:coverage    # покрытие
RUN_MONGO_TESTS=1 npx jest tests/integration tests/e2e   # нужна MongoDB / mongodb-memory-server
```
Интеграционные и E2E-тесты требуют реальной MongoDB, поэтому по умолчанию пропускаются.

## Docker и CI
```bash
npm run docker:up
```
GitHub Actions (`.github/workflows/ci.yml`): lint → тесты → покрытие → сборка Docker-образа →
публикация в registry → деплой на staging.

## Безопасность
Helmet, CORS-белый список, rate limiting (100/мин на IP), JWT (access 15 мин + refresh 7 дней,
HS256), bcrypt (10 раундов), Joi-валидация, защита от NoSQL-инъекций, параметризованные запросы,
секреты в переменных окружения, ограничение размера тела запроса.
