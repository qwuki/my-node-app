// Задание 1. Создание и чтение файлов
const fsp = require('fs/promises');
const path = require('path');
const { VARIANT, STUDENT, GROUP, FAVORITES_TITLE, FAVORITES } = require('./config');
const { formatDate, handleError } = require('./utils');

async function main() {
  const fileName = `student_${VARIANT}.txt`;
  const filePath = path.join('.', fileName); // относительный путь

  try {
    // 1. Формируем строки файла
    const lines = [
      `Студент: ${STUDENT}`,
      `Группа: ${GROUP}`,
      `Вариант: ${VARIANT}`,
      `Дата: ${formatDate()}`,
      `${FAVORITES_TITLE}:`,
      ...FAVORITES.map((item, i) => `${i + 1}. ${item}`)
    ];

    // 2. Создаём файл (перезаписывает, если он уже был)
    await fsp.writeFile(filePath, lines.join('\n') + '\n', 'utf8');
    console.log(`Создан файл: ${fileName}`);

    // 3. Считаем количество строк в файле и дописываем в конец
    const current = await fsp.readFile(filePath, 'utf8');
    const count = current.split('\n').filter((l) => l.length > 0).length;
    await fsp.appendFile(filePath, `Количество записей: ${count}\n`, 'utf8');

    // 4. Читаем итоговый файл и выводим в консоль
    const result = await fsp.readFile(filePath, 'utf8');
    const line = '─'.repeat(33);
    console.log('Содержимое файла:');
    console.log(line);
    console.log(result.trimEnd());
    console.log(line);
  } catch (err) {
    handleError(err);
  }
}

main();