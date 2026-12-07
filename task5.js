// Задание 5. Копирование и синхронизация (вариант 10)
// Доп. условие варианта: проверка контрольных сумм MD5 для файлов > 500 КБ
// Запуск:
//   node task5.js            - создать source_10 (если нет), скопировать, сравнить
//   node task5.js --recreate - пересоздать source_10 заново
//   node task5.js --sync     - только сравнить source_10 и backup_10
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { pipeline } = require('stream/promises');
const { VARIANT } = require('./config');
const { formatSize, exists, handleError } = require('./utils');

const SRC = path.join('.', `source_${VARIANT}`);
const DST = path.join('.', `backup_${VARIANT}`);
const REPORT = path.join('.', `sync_report_${VARIANT}.txt`);

const MB = 1024 * 1024;
const CHUNK = 512 * 1024;                              // размер чанка 512 КБ
const MD5_LIMIT = 500 * 1024;                          // MD5 для файлов > 500 КБ
const STREAM_EXT = new Set(['.txt', '.js', '.json']);  // копируем потоками
const IMAGE_EXT = new Set(['.jpg', '.png', '.gif']);   // копируем обычным способом

/* ---------- 1. Создание тестовой структуры ---------- */

/** Генерирует содержимое файла заданного размера */
function makeContent(ext, size, n) {
  if (IMAGE_EXT.has(ext)) return crypto.randomBytes(size); // «бинарные» данные
  if (ext === '.json') {
    return Buffer.from(JSON.stringify({ id: n, payload: 'A'.repeat(Math.max(size - 30, 1)) }));
  }
  const line = `line ${n} some text for file\n`;
  return Buffer.from(line.repeat(Math.ceil(size / line.length)).slice(0, size));
}

async function createSource() {
  await fsp.rm(SRC, { recursive: true, force: true });
  await fsp.mkdir(SRC, { recursive: true });

  const exts = ['.txt', '.js', '.json', '.md', '.jpg', '.png', '.gif', '.log', '.csv'];
  const sizeFor = (i) => {
    if (i === 7) return Math.round(1.5 * MB);  // > 1 МБ (чанки по 512 КБ)
    if (i === 14) return Math.round(1.2 * MB); // ещё один > 1 МБ
    if (i === 10) return 600 * 1024;           // > 500 КБ (проверка MD5)
    return 2048 + i * 3000;                    // небольшие файлы разных размеров
  };

  // 20 файлов с разными расширениями и размерами
  for (let i = 1; i <= 20; i++) {
    const ext = exts[(i - 1) % exts.length];
    await fsp.writeFile(path.join(SRC, `file_${i}${ext}`), makeContent(ext, sizeFor(i), i));
  }

  // 3 подпапки с файлами внутри
  const subs = {
    docs: ['.txt', '.md', '.json'],
    images: ['.jpg', '.png', '.gif'],
    scripts: ['.js', '.js', '.txt']
  };
  let n = 100;
  for (const [folder, list] of Object.entries(subs)) {
    await fsp.mkdir(path.join(SRC, folder), { recursive: true });
    for (let j = 0; j < list.length; j++) {
      n++;
      await fsp.writeFile(
        path.join(SRC, folder, `item_${j + 1}${list[j]}`),
        makeContent(list[j], 5000 + j * 4000, n)
      );
    }
  }

  // manifest.json с описанием всех файлов
  const files = await walk(SRC);
  const manifest = files.map((f) => ({
    path: f.rel.split(path.sep).join('/'),
    size: f.size,
    ext: f.ext
  }));
  await fsp.writeFile(
    path.join(SRC, 'manifest.json'),
    JSON.stringify({ variant: VARIANT, totalFiles: manifest.length, files: manifest }, null, 2)
  );
  console.log(`🛠  Тестовая структура создана: ${SRC}`);
}

/* ---------- Вспомогательные функции ---------- */

/** Рекурсивный список файлов с относительными путями */
async function walk(dir, base = dir) {
  const out = [];
  for (const e of await fsp.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      out.push(...(await walk(full, base)));
    } else if (e.isFile()) {
      const st = await fsp.stat(full);
      out.push({
        rel: path.relative(base, full),
        full,
        size: st.size,
        mtimeMs: st.mtimeMs,
        ext: path.extname(e.name).toLowerCase()
      });
    }
  }
  return out;
}

/** MD5 файла (считается потоково) */
async function md5(file) {
  const hash = crypto.createHash('md5');
  await pipeline(fs.createReadStream(file), hash);
  return hash.digest('hex');
}

/* ---------- 2. Способы копирования ---------- */

/** Потоковое копирование (для файлов > 1 МБ блоками по 512 КБ) */
async function copyByStream(src, dst, size) {
  await pipeline(
    fs.createReadStream(src, { highWaterMark: size > MB ? CHUNK : 64 * 1024 }),
    fs.createWriteStream(dst)
  );
}

/** Обычное копирование больших файлов вручную чанками по 512 КБ */
async function copyInChunks(src, dst) {
  const inH = await fsp.open(src, 'r');
  const outH = await fsp.open(dst, 'w');
  const buf = Buffer.alloc(CHUNK);
  try {
    let pos = 0;
    for (;;) {
      const { bytesRead } = await inH.read(buf, 0, CHUNK, pos);
      if (!bytesRead) break;
      await outH.write(buf, 0, bytesRead, pos);
      pos += bytesRead;
    }
  } finally {
    await inH.close();
    await outH.close();
  }
}

/* ---------- Копирование всей структуры ---------- */

async function backup() {
  const t0 = Date.now();
  const files = await walk(SRC);

  console.log(`📂 Исходная директория: ${SRC}`);
  console.log(`📂 Директория назначения: ${DST}`);
  console.log(`📋 Обнаружено файлов: ${files.length}`);

  // Сводка по типам
  const groups = {};
  for (const f of files) {
    const key = STREAM_EXT.has(f.ext) ? `${f.ext} - потоковое копирование`
      : IMAGE_EXT.has(f.ext) ? `${f.ext} - обычное копирование`
      : 'другие - обычное копирование';
    groups[key] = groups[key] || { c: 0, s: 0 };
    groups[key].c++;
    groups[key].s += f.size;
  }
  for (const [k, v] of Object.entries(groups)) {
    console.log(`   ├── ${k}: ${v.c} файлов (${formatSize(v.s)})`);
  }

  // Копируем с чистого листа
  await fsp.rm(DST, { recursive: true, force: true });
  await fsp.mkdir(DST, { recursive: true });

  const st = { stream: 0, normal: 0, bytes: 0, md5fail: 0 };
  let done = 0;

  for (const f of files) {
    const dst = path.join(DST, f.rel);
    await fsp.mkdir(path.dirname(dst), { recursive: true }); // сохраняем структуру папок

    if (STREAM_EXT.has(f.ext)) {
      await copyByStream(f.full, dst, f.size);
      st.stream++;
    } else if (f.size > MB) {
      await copyInChunks(f.full, dst);
      st.normal++;
    } else {
      await fsp.copyFile(f.full, dst);
      st.normal++;
    }
    st.bytes += f.size;

    // Сохраняем время изменения исходного файла (нужно для сравнения)
    await fsp.utimes(dst, new Date(), new Date(f.mtimeMs));

    // Вариант 10: проверка MD5 для файлов > 500 КБ
    if (f.size > MD5_LIMIT) {
      const ok = (await md5(f.full)) === (await md5(dst));
      if (!ok) st.md5fail++;
      process.stdout.write(`\n   🔐 MD5 ${f.rel}: ${ok ? 'совпадает ✅' : 'НЕ СОВПАДАЕТ ❌'}\n`);
    }

    done++;
    process.stdout.write(`\r⏳ Прогресс копирования: ${done}/${files.length} файлов`);
  }

  console.log('\n✅ Копирование завершено!');
  console.log('📊 Статистика:');
  console.log(`- Скопировано файлов: ${st.stream + st.normal}`);
  console.log(`- Потоковое копирование: ${st.stream} файлов`);
  console.log(`- Обычное копирование: ${st.normal} файлов`);
  console.log(`- Общий размер: ${formatSize(st.bytes)}`);
  console.log(`- Ошибок MD5: ${st.md5fail}`);
  console.log(`- Время выполнения: ${((Date.now() - t0) / 1000).toFixed(2)} сек`);
}

/* ---------- 3. Синхронизация (сравнение) ---------- */

async function compareDirs() {
  const s = new Map((await walk(SRC)).map((f) => [f.rel, f]));
  const b = new Map((await walk(DST)).map((f) => [f.rel, f]));

  const added = [], deleted = [], changed = [];
  let same = 0;

  for (const [rel, sf] of s) {
    const bf = b.get(rel);
    if (!bf) { added.push(rel); continue; } // есть в source, нет в backup

    const reasons = [];
    if (sf.size !== bf.size) reasons.push('size');
    if (Math.abs(sf.mtimeMs - bf.mtimeMs) > 1000) reasons.push('modified');
    // Для файлов > 500 КБ дополнительно сверяем MD5
    if (sf.size > MD5_LIMIT && !reasons.length) {
      if ((await md5(sf.full)) !== (await md5(bf.full))) reasons.push('md5');
    }

    if (reasons.length) changed.push(`${rel} (${reasons.join(', ')})`);
    else same++;
  }
  for (const rel of b.keys()) if (!s.has(rel)) deleted.push(rel); // есть в backup, нет в source

  console.log('🔄 Сравнение директорий:');
  console.log(`- Совпадают: ${same} файлов`);
  console.log(`- Изменены: ${changed.length} файлов`);
  console.log(`- Добавлены: ${added.length} файлов`);
  console.log(`- Удалены: ${deleted.length} файлов`);

  const list = (title, arr) => [`${title} (${arr.length}):`, ...arr.map((x) => `  - ${x}`), ''];
  const text = [
    `Отчёт синхронизации (вариант ${VARIANT})`,
    `Источник: ${SRC}`,
    `Копия: ${DST}`,
    '',
    `Совпадают: ${same}`,
    '',
    ...list('Изменены', changed),
    ...list('Добавлены (есть в source, нет в backup)', added),
    ...list('Удалены (есть в backup, нет в source)', deleted)
  ].join('\n');

  await fsp.writeFile(REPORT, text, 'utf8');
  console.log(`📄 Отчет сохранен: ${path.basename(REPORT)}`);
}

/* ---------- main ---------- */

async function main() {
  try {
    const args = process.argv.slice(2);

    if (args.includes('--sync')) {
      await compareDirs(); // только сравнение
      return;
    }
    if (args.includes('--recreate') || !(await exists(SRC))) await createSource();

    await backup();
    console.log('');
    await compareDirs();
  } catch (err) {
    handleError(err);
  }
}

main();