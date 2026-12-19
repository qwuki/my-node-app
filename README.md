# ЛР22. Подключение к MySQL и работа с БД (ББМО-01-23)

## Подготовка
1. `mysql -u root -p < setup.sql` — создаёт БД `bbmo_01_23` и пользователя `student`.
2. `cp .env.example .env` и впишите свой пароль.
3. `npm install`

## Запуск
| Задание | Команда |
|---|---|
| 1 (успех) | `npm run task1` |
| 1 (ошибка пароля) | `npm run task1:badpass` |
| 2 CRUD | `npm run task2` |
| 3 ошибки/стрим/транзакции | `npm run task3` (лучше `node --expose-gc task3/mysql-errors.js`) |
| 4 DAO | `npm run task4` |
| 5 Koa API | `npm run migrate`, `npm start`; откат: `npm run migrate:rollback` |

## Примеры curl для задания 5
```bash
curl "http://localhost:3000/api/students?limit=3"
curl -X POST localhost:3000/api/groups -H "Content-Type: application/json" -d '{"name":"ББМО-01-23"}'
curl -X POST localhost:3000/api/students/batch -H "Content-Type: application/json" \
 -d '[{"name":"Анна","group_name":"ББМО-01-23","course":2,"grade":4.7},{"name":"Олег","group_name":"ББМО-01-23","course":2,"grade":3.9}]'
# откат: вторая запись с несуществующей группой -> 400, ничего не сохранится
curl -X POST localhost:3000/api/students/batch -H "Content-Type: application/json" \
 -d '[{"name":"Анна","group_name":"ББМО-01-23","course":2},{"name":"Олег","group_name":"ББМО-99-99","course":2}]'
curl localhost:3000/api/students/stats
curl localhost:3000/api/cache/stats
curl localhost:3000/api/metrics
```
Сначала создайте группу `ББМО-01-23` (POST /api/groups), иначе из-за внешнего ключа студента не добавить.

## Git
```bash
git init && git add . && git commit -m "ЛР22: MySQL, DAO, Koa API"
git branch -M main && git remote add origin <URL>
git checkout -b lab22 && git push -u origin lab22   # затем Pull Request на GitHub
```
