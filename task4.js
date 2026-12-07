// Задание 4. Потоковая обработка данных (вариант 10)
// Доп. условие варианта: найти 10 самых часто встречающихся чисел
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { once } = require('events');
const { VARIANT } = require('./config');
const { formatSize, fmtNum, exists, handleError } = require('./utils');

const TOTAL_LINES = 100000;   // сколько строк генерировать
const BUFFER = 64 * 1024;     // буфер чтения 64 КБ

const dataFile = path.join('.', `data_${VARIANT}.txt`);
const outFile = path.join('.', `processed_${VARIANT}.txt`);

/** Генерация файла через поток записи (с учётом backpressure) */
async function generate() {
  console.log(`Генерация файла ${path.basename(dataFile)}...`);
  const ws = fs.createWriteStream(dataFile, { encoding: 'utf8' });
  for (let i = 1; i <= TOTAL_LINES; i++) {
    const rnd = Math.floor(Math.random() * 1000) + 1;
    // Если буфер записи переполнен, ждём события drain
    if (!ws.write(`${i}, ${rnd}, Вариант ${VARIANT}\n`)) await once(ws, 'drain');
  }
  ws.end();
  await once(ws, 'finish');
}

async function main() {
  const t0 = process.hrtime.bigint();
  try {
    if (!(await exists(dataFile))) await generate();

    const size = (await fsp.stat(dataFile)).size;
    console.log(`📊 Обработка файла: ${path.basename(dataFile)}`);
    console.log(`Размер файла: ${formatSize(size)}`);

    // В памяти хранятся только счётчики, а не весь файл
    let lines = 0, sum = 0, min = Infinity, max = -Infinity;
    const freq = new Map();            // число -> сколько раз встретилось
    let bytesRead = 0, nextPct = 10, leftover = '';

    /** Разбор одной строки вида "1, 847, Вариант 10" */
    const handleLine = (line) => {
      if (!line.trim()) return;
      const num = parseInt(line.split(',')[1], 10);
      if (Number.isNaN(num)) return; // битая строка пропускается
      lines++;
      sum += num;
      if (num < min) min = num;
      if (num > max) max = num;
      freq.set(num, (freq.get(num) || 0) + 1);
    };

    /** Вывод прогресса каждые 10% */
    const printProgress = () => {
      const pct = Math.floor((bytesRead / size) * 100);
      while (nextPct <= pct && nextPct <= 100) {
        console.log(`⏳ Прогресс: ${nextPct}% (${fmtNum(lines)} строк обработано)`);
        nextPct += 10;
      }
    };

    // Потоковое чтение блоками по 64 КБ
    const rs = fs.createReadStream(dataFile, { encoding: 'utf8', highWaterMark: BUFFER });
    for await (const chunk of rs) {
      bytesRead += Buffer.byteLength(chunk);
      const parts = (leftover + chunk).split('\n');
      leftover = parts.pop(); // последняя строка блока может быть неполной
      for (const l of parts) handleLine(l);
      printProgress();
    }
    handleLine(leftover); // хвост файла
    bytesRead = size;
    printProgress();

    if (lines === 0) throw new Error('В файле нет корректных строк');

    // 10 самых частых чисел (при равенстве частот сначала меньшее число)
    const top10 = [...freq.entries()]
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .slice(0, 10);

    const seconds = Number(process.hrtime.bigint() - t0) / 1e9;
    const result = [
      `Всего строк: ${fmtNum(lines)}`,
      `Сумма чисел: ${fmtNum(sum)}`,
      `Среднее значение: ${(sum / lines).toFixed(2)}`,
      `Максимальное число: ${max}`,
      `Минимальное число: ${min}`,
      '10 самых частых чисел:',
      ...top10.map(([n, c], i) => `  ${i + 1}. число ${n} - ${fmtNum(c)} раз`),
      `Время выполнения: ${seconds.toFixed(2)} сек`
    ];

    await fsp.writeFile(outFile, result.join('\n') + '\n', 'utf8');

    console.log('✅ Обработка завершена!');
    console.log('📊 Результаты:');
    result.forEach((r) => console.log(`- ${r}`));
    console.log(`📄 Результаты сохранены в: ${path.basename(outFile)}`);
  } catch (err) {
    handleError(err);
  }
}

main();