// Задание 3. Поиск и фильтрация файлов (вариант 10)
// Условие варианта: игнорировать папки node_modules и .git
// Запуск: node task3.js [путь_к_папке]
const fsp = require('fs/promises');
const path = require('path');
const { VARIANT } = require('./config');
const { formatSize, fmtNum, plural, handleError } = require('./utils');

const target = process.argv[2] || '.'; // путь из аргументов или текущая папка
const IGNORED = ['node_modules', '.git'];

const acc = { folders: 0, files: [] };

/** Рекурсивное сканирование директории */
async function scan(dir) {
  let entries;
  try {
    entries = await fsp.readdir(dir, { withFileTypes: true });
  } catch (err) {
    console.warn(`⚠️  Пропущено (${err.code}): ${dir}`);
    return;
  }

  for (const e of entries) {
    const full = path.join(dir, e.name);

    if (e.isDirectory()) {
      if (IGNORED.includes(e.name)) continue; // игнорируем node_modules и .git
      acc.folders++;
      await scan(full);
    } else if (e.isFile()) {
      try {
        const st = await fsp.stat(full);
        const ext = path.extname(e.name).toLowerCase() || '(без расширения)';
        acc.files.push({ name: e.name, path: full, size: st.size, ext });
      } catch (err) {
        console.warn(`⚠️  Не удалось прочитать (${err.code}): ${full}`);
      }
    }
  }
}

async function main() {
  try {
    const st = await fsp.stat(target);
    if (!st.isDirectory()) {
      throw Object.assign(new Error('Указанный путь не папка'), { code: 'ENOTDIR', path: target });
    }

    await scan(target);

    const totalSize = acc.files.reduce((s, f) => s + f.size, 0);

    // Группировка по расширениям
    const byExt = {};
    for (const f of acc.files) {
      byExt[f.ext] = byExt[f.ext] || { count: 0, size: 0 };
      byExt[f.ext].count++;
      byExt[f.ext].size += f.size;
    }
    const extList = Object.entries(byExt).sort((a, b) => b[1].count - a[1].count);

    const sorted = [...acc.files].sort((a, b) => b.size - a.size);
    const top = (arr) => arr.slice(0, 5).map((f) => ({ name: f.name, size: f.size, path: f.path }));
    const biggest = top(sorted);
    const smallest = top([...sorted].reverse());

    // ===== Вывод =====
    console.log(`📊 Анализ директории: ${target}`);
    console.log(`📁 Общее количество папок: ${acc.folders}`);
    console.log(`📄 Общее количество файлов: ${acc.files.length}`);
    console.log(`💾 Общий размер: ${formatSize(totalSize)} (${fmtNum(totalSize)} байт)`);

    console.log('📂 Расширения файлов:');
    for (const [ext, v] of extList) {
      console.log(`   ${ext}: ${v.count} ${plural(v.count, 'файл', 'файла', 'файлов')} (${formatSize(v.size)})`);
    }

    console.log('🏆 Топ-5 самых больших файлов:');
    biggest.forEach((f, i) => console.log(`   ${i + 1}. ${f.name} (${formatSize(f.size)}) - ${f.path}`));

    console.log('🔹 Топ-5 самых маленьких файлов:');
    smallest.forEach((f, i) => console.log(`   ${i + 1}. ${f.name} (${formatSize(f.size)}) - ${f.path}`));

    // ===== Отчёт JSON =====
    const report = {
      directory: target,
      variant: VARIANT,
      totalFolders: acc.folders,
      totalFiles: acc.files.length,
      totalSizeBytes: totalSize,
      totalSizeKB: +(totalSize / 1024).toFixed(2),
      totalSizeMB: +(totalSize / 1024 / 1024).toFixed(2),
      extensions: Object.fromEntries(extList),
      top5Biggest: biggest,
      top5Smallest: smallest
    };
    const reportName = `report_${VARIANT}.json`;
    await fsp.writeFile(path.join('.', reportName), JSON.stringify(report, null, 2), 'utf8');
    console.log(`📄 Отчет сохранен: ${reportName}`);
  } catch (err) {
    handleError(err);
  }
}

main();