#!/usr/bin/env node
// ЛР №17, Задание 1: простое CLI на process.argv
// Жизненный цикл: инициализация -> логика -> завершение с кодом возврата
const NAME = 'my-cli';
const GROUP = 'ББМО-01-23';
const STUDENT = 'Лискович Егор Вадимович';
const LAB = 17;

function printHelp() {
  console.log(`Использование: ${NAME} <команда> [аргументы]
Доступные команды:
  greet <имя> - поприветствовать пользователя
  info - вывести информацию о группе`);
}

// Возвращает код завершения (0 — успех, 1 — ошибка)
function main(args) {
  const [command, ...rest] = args; // process.argv: [node, скрипт, ...аргументы] -> берём с 3-го элемента

  if (!command || command === '--help' || command === '-h') {
    printHelp();
    return 0;
  }

  switch (command) {
    case 'greet': {
      const name = rest.join(' ').trim();
      if (!name) {
        console.error('Ошибка: не указано имя\nИспользование: my-cli greet <имя>');
        return 1;
      }
      console.log(`Привет, ${name}! Добро пожаловать в CLI-приложение группы ${GROUP}.`);
      return 0;
    }
    case 'info':
      console.log(`Группа: ${GROUP}
Студент: ${STUDENT}
Лабораторная работа: №${LAB}
Дата: ${new Date().toISOString().slice(0, 10)}`);
      return 0;
    default:
      // ошибки — в stderr, не в stdout
      console.error(`Ошибка: неизвестная команда "${command}"\nДля справки используйте: ${NAME} --help`);
      return 1;
  }
}

// exitCode вместо process.exit(): даёт Node корректно дописать буферы вывода
process.exitCode = main(process.argv.slice(2));
