const fsp = require('fs/promises');
const path = require('path');
const { VARIANT } = require('./config');
const { formatDate, handleError } = require('./utils');

const ROOT = path.join('.', `project_${VARIANT}`);

const FOLDERS = {
  '': 'Корневая папка проекта',
  'src': 'Исходный код проекта',
  'src/modules': 'Модули приложения',
  'src/components': 'Компоненты приложения',
  'src/utils': 'Вспомогательные утилиты',
  'data': 'Данные проекта',
  'data/input': 'Входные данные',
  'data/output': 'Выходные данные (результаты работы)',
  'temp': 'Временные файлы'
};

const toPath = (rel) => path.join(ROOT, ...rel.split('/').filter(Boolean));

/** Рекурсивный вывод дерева каталогов */
async function printTree(dir, prefix = '') {
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  // Сначала папки, потом файлы, внутри по алфавиту
  entries.sort((a, b) =>
    (Number(b.isDirectory()) - Number(a.isDirectory())) || a.name.localeCompare(b.name)
  );
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const last = i === entries.length - 1;
    console.log(prefix + (last ? '└── ' : '├── ') + e.name + (e.isDirectory() ? '/' : ''));
    if (e.isDirectory()) {
      await printTree(path.join(dir, e.name), prefix + (last ? '    ' : '│   '));
    }
  }
}

async function showTree(title) {
  console.log(`\n${title}`);
  console.log(path.basename(ROOT) + '/');
  await printTree(ROOT);
}

async function main() {
  try {
    // Чистим результат прошлого запуска, чтобы программу можно было запускать повторно
    await fsp.rm(ROOT, { recursive: true, force: true });

    // 1-2. Создаём структуру, в каждой папке info.txt и README.md с датой
    for (const [rel, description] of Object.entries(FOLDERS)) {
      const dir = toPath(rel);
      await fsp.mkdir(dir, { recursive: true });
      await fsp.writeFile(path.join(dir, 'info.txt'), `Назначение папки: ${description}\n`, 'utf8');
      await fsp.writeFile(path.join(dir, 'README.md'), `# ${description}\n\nДата: ${formatDate()}\n`, 'utf8');
    }
    console.log(`Структура создана в папке ${ROOT}`);

    // 3. Дерево после создания
    await showTree('📂 Созданная структура:');

    // 4. Перемещаем temp внутрь data
    await fsp.rename(toPath('temp'), toPath('data/temp'));
    console.log('\n➡️  Папка temp перемещена в data/temp');

    // 5. Переименовываем data/output в data/results
    await fsp.rename(toPath('data/output'), toPath('data/results'));
    console.log('✏️  Папка data/output переименована в data/results');

    // 6. Удаляем temp со всем содержимым
    await fsp.rm(toPath('data/temp'), { recursive: true, force: true });
    console.log('🗑  Папка data/temp удалена');

    // 7. Дерево после изменений
    await showTree('📂 Обновлённая структура:');
  } catch (err) {
    handleError(err);
  }
}

main();