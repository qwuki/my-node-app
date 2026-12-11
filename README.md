# ЛР №17 — CLI-приложения

Студент: Лискович Егор Вадимович, вариант 10, группа ББМО-01-23.

    npm install

| Задание | Запуск |
|---|---|
| 1. process.argv | `node tasks/task1.js` / `greet "Иван"` / `info` |
| 2. commander | `node tasks/task2.js --help` / `generate --type pdf -o report.pdf -v` |
| 3. inquirer | `node tasks/task3.js init` |
| 4. chalk/ora/cli-progress | `node tasks/task4.js process --files a.txt b.txt` |
| 5. полноценное CLI | `node bin/my-cli.js --help` или `npm link` → `my-cli --help` |

Тесты: `npm test`. Бинарник: `npm run build:bin` (папка `release/`).
