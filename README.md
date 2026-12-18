# ЛР23. MongoDB средствами Node.js (группа ББМО-01-23)

Работа с MongoDB через официальный драйвер `mongodb`: подключение, CRUD, курсоры и агрегации,
транзакции и Change Streams, а также полноценный DAO + REST API на Koa.js.

## Требования
- Node.js 18+
- MongoDB 6+ (в работах использован сервер MongoDB 9.0)

## Подготовка
1. Запустить `mongod` (для транзакций и Change Streams — в режиме реплика-сета):
   ```bash
   mongod --replSet rs0 --port 27017 --dbpath <путь к data>
   ```
2. Инициализировать реплика-сет:
   ```bash
   npm run mongo:init
   ```
3. `cp .env.example .env` и указать свои значения (`MONGO_URI`, `DB_NAME`, `GROUP_NAME`).
4. `npm install`

## Задания
| № | Что делает | Запуск |
|---|---|---|
| 1 | Подключение, информация о сервере, heartbeat | `npm run task1` |
| 1 (ошибка) | Неверный URI / недоступный сервер | `npm run task1:baduri` |
| 2 | CRUD, проекции, индексы | `npm run task2` |
| 3 | Курсоры, агрегации, потоковая обработка, индексы, текстовый поиск | `npm run task3` |
| 4 | Транзакции, реплика-сет, Change Streams, Read Preference | `npm run task4` |
| 5 | DAO + Koa REST API + WebSocket + Change Streams | `npm start` |

## REST API (задание 5)
| Метод | Путь |
|---|---|
| GET | `/api/students?limit=3&offset=0&group_name=ББМО-01-23&course=2&grade_min=4&grade_max=5&sort=-grade` |
| GET | `/api/students/stats` |
| GET | `/api/students/search?q=Иван` |
| GET | `/api/students/:id` |
| POST | `/api/students` |
| POST | `/api/students/batch` (транзакция) |
| PUT | `/api/students/:id` |
| DELETE | `/api/students/:id` |
| GET | `/api/metrics`, `/api/cache/stats`, `/api/health` |

WebSocket-уведомления об изменениях коллекции: `ws://localhost:3001`.

## Скриншоты
Результаты выполнения лежат в `screenshots/` (сняты с реальных запусков).
