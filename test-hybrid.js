const { HybridFileManager, FileOperationError } = require('./fileOperationsHybrid');

const fm = new HybridFileManager('./test-data-hybrid');

async function main() {
  console.log('=== ГИБРИДНЫЙ МОДУЛЬ ===\n');

  // 1. Колбэк-стиль
  console.log('1. Стиль колбэков:');
  await new Promise((resolve) => {
    fm.createFile('cb.txt', 'Файл через колбэк', (err, p) => {
      if (err) { console.error(' ❌', err.message); return resolve(); }
      console.log(` ✅ Создан: ${p}`);
      fm.readFile('cb.txt', (err, data) => {
        console.log(err ? ` ❌ ${err.message}` : ` ✅ Прочитано: "${data}"`);
        resolve();
      });
    });
  });

  // 2. Промис-стиль
  console.log('\n2. Стиль промисов (async/await):');
  await fm.createFile('pr.txt', 'Файл через промис');
  console.log(` ✅ Прочитано: "${await fm.readFile('pr.txt')}"`);
  console.log(' ✅ Список:', await fm.listFiles());

  // 3. Обработка ошибок
  console.log('\n3. Обработка ошибок:');

  // 3.1 Несуществующий файл (промис)
  try {
    await fm.readFile('net-takogo.txt');
  } catch (err) {
    console.log(` ✅ Промис: ${err.name} [${err.code}] ${err.message}`);
  }

  // 3.2 Несуществующий файл (колбэк)
  await new Promise((resolve) => {
    fm.readFile('net-takogo.txt', (err) => {
      console.log(` ✅ Колбэк: ${err instanceof FileOperationError} [${err.code}] ${err.message}`);
      resolve();
    });
  });

  // 3.3 Path traversal
  try {
    await fm.readFile('../package.json');
  } catch (err) {
    console.log(` ✅ Защита от ../ : [${err.code}] ${err.message}`);
  }

  // 3.4 Пустое имя
  try {
    await fm.createFile('', 'x');
  } catch (err) {
    console.log(` ✅ Пустое имя: [${err.code}] ${err.message}`);
  }

  // Очистка
  console.log('\n4. Очистка...');
  for (const f of await fm.listFiles()) {
    await fm.deleteFile(f);
    console.log(` ✅ ${f} удалён`);
  }
  console.log('\n✅ Готово!');
}

main();