/**
 * Задание 5. Полноценный конвейер обработки данных:
 * Readable (10000 студентов) → Validate → Enrich → Filter → Format → Writable (students.csv)
 * + backpressure, мониторинг, errors.log, отмена по таймауту (AbortController), сравнение с async iterator.
 *
 * Запуск:  node stream-pipeline.js
 * Параметры (необязательные):
 *   --delay=20     пауза источника на каждую порцию из 100 записей, мс (имитация медленного источника)
 *   --total=10000  сколько записей генерировать
 *   --timeout=10   таймаут основного конвейера, сек
 */
const fs = require('fs');
const path = require('path');
const { once } = require('events');
const { pipeline } = require('stream/promises');

const { GROUP, STUDENT } = require('./lib/config');
const { StudentSource, validateStudent, enrichStudent, isPassing, toCsvLine, CSV_HEADER } = require('./lib/students');
const { ValidateTransform, EnrichTransform, FilterTransform, FormatTransform } = require('./lib/transforms');
const { CsvFileSink } = require('./lib/sink');
const { Monitor, formatSize, formatNum } = require('./lib/monitor');
const { ErrorLog } = require('./lib/errorLog');

// ---------- Параметры ----------
const arg = (name, def) => {
  const m = process.argv.find((a) => a.startsWith(`--${name}=`));
  return m ? Number(m.split('=')[1]) : def;
};
const DELAY_MS = arg('delay', 20);
const TOTAL = arg('total', 10000);
const TIMEOUT_SEC = arg('timeout', 10);

const OUT_DIR = path.join(__dirname, 'output');
fs.mkdirSync(OUT_DIR, { recursive: true });
const CSV_FILE = path.join(OUT_DIR, 'students.csv');
const CSV_ASYNC_FILE = path.join(OUT_DIR, 'students-async.csv');
const CSV_TIMEOUT_FILE = path.join(OUT_DIR, 'students-timeout.csv');
const ERROR_LOG = path.join(OUT_DIR, 'errors.log');

// Размеры буферов (в объектах; для файла — в байтах). Небольшие значения делают backpressure наглядным.
const HWM = { source: 100, transform: 8, sink: 16, file: 1024 };

const newStats = () => ({ generated: 0, validated: 0, enriched: 0, passed: 0, dropped: 0, errors: 0, written: 0 });
const sec = (n) => n.toFixed(1).replace('.', ',');
const isAbort = (e) => e && (e.name === 'AbortError' || e.code === 'ABORT_ERR');

/** Слушатель 'error' на КАЖДОМ потоке: пишем в errors.log и в консоль (отмену по таймауту не считаем ошибкой потока) */
function attachErrorListeners(streams, errorLog) {
  for (const [name, stream] of Object.entries(streams)) {
    stream.on('error', (err) => {
      if (isAbort(err)) return;
      if (errorLog) errorLog.stream_(name, err);
      console.error(`[ERROR] Поток ${name}: ${err.message}`);
    });
  }
}

/**
 * Собирает и запускает конвейер.
 * pipeline() сам соединяет потоки, пробрасывает ошибки и уничтожает ВСЕ потоки при сбое или отмене.
 */
async function runPipeline({ delayMs, timeoutMs, outFile, total, errorLog, showProgress }) {
  const stats = newStats();
  const monitor = new Monitor({ total, stats });

  // highWaterMark у каждого потока задан явно (в объектах), чтобы backpressure был наглядным
  const source = new StudentSource({ total, delayMs, highWaterMark: HWM.source, stats });
  const validate = new ValidateTransform({ stats, errorLog, highWaterMark: HWM.transform });
  const enrich = new EnrichTransform({ stats, highWaterMark: HWM.transform });
  const filter = new FilterTransform({ stats, highWaterMark: HWM.transform, onProgress: showProgress ? () => monitor.tick() : undefined });
  const format = new FormatTransform({ highWaterMark: HWM.transform });
  const sink = new CsvFileSink({ filePath: outFile, stats, highWaterMark: HWM.sink, fileHighWaterMark: HWM.file });
  const named = { source, validate, enrich, filter, format, sink };
  attachErrorListeners(named, errorLog);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);   // отмена по таймауту
  const startedAt = process.hrtime.bigint();
  let error = null;
  try {
    await pipeline(source, validate, enrich, filter, format, sink, { signal: controller.signal });
    if (showProgress) monitor.finish();
  } catch (e) {
    error = e;
    if (showProgress && monitor.tty) process.stdout.write('\n');
  } finally {
    clearTimeout(timer);
  }
  if (!sink.file.closed) await once(sink.file, 'close');           // дожидаемся закрытия файла
  const seconds = Number(process.hrtime.bigint() - startedAt) / 1e9;
  return { stats, source, sink, named, error, aborted: controller.signal.aborted, seconds, monitor };
}

/** Альтернатива: тот же конвейер через for await + ручной backpressure */
async function runAsyncIterator({ delayMs, total, outFile }) {
  const stats = newStats();
  const source = new StudentSource({ total, delayMs, highWaterMark: HWM.source, stats });
  const out = fs.createWriteStream(outFile, { highWaterMark: 1024 });
  const startedAt = process.hrtime.bigint();

  out.write(`${CSV_HEADER}\n`);
  for await (const student of source) {                          // читаем поток как обычную последовательность
    const problem = validateStudent(student);
    if (problem) { stats.errors++; continue; }
    const enriched = enrichStudent(student);
    if (!isPassing(enriched)) { stats.dropped++; continue; }
    stats.passed++;
    if (!out.write(toCsvLine(enriched))) await once(out, 'drain'); // backpressure вручную
    stats.written++;
  }
  out.end();
  await once(out, 'close');
  const seconds = Number(process.hrtime.bigint() - startedAt) / 1e9;
  return { stats, seconds };
}

const head = (p, n) => fs.readFileSync(p, 'utf8').split('\n').slice(0, n).join('\n');

(async () => {
  const errorLog = new ErrorLog(ERROR_LOG);

  // ================= 1. Основной запуск =================
  console.log(`=== Конвейер обработки данных (группа ${GROUP}) ===`);
  console.log(`Студент: ${STUDENT}`);
  console.log(`Источник: ${formatNum(TOTAL)} студентов (порциями по 100, seed = "${GROUP}")`);
  console.log('Фильтр: оценка > 3');
  console.log('Конвейер: source → validate → enrich → filter → format → sink(students.csv)\n');

  const main = await runPipeline({
    delayMs: DELAY_MS, timeoutMs: TIMEOUT_SEC * 1000, outFile: CSV_FILE, total: TOTAL, errorLog, showProgress: true,
  });
  if (main.error) {
    console.log(`✖ Конвейер завершился ошибкой: ${main.error.message}`);
    errorLog.info(`Конвейер завершился ошибкой: ${main.error.message}`);
  }
  const s = main.stats;

  console.log('\n=== Результаты ===');
  console.log(`Всего сгенерировано: ${formatNum(s.generated)}`);
  console.log(`Прошло валидацию: ${formatNum(s.validated)}`);
  console.log(`Обогащено: ${formatNum(s.enriched)}`);
  console.log(`Отфильтровано (оценка > 3): ${formatNum(s.passed)}   (отброшено фильтром: ${formatNum(s.dropped)})`);
  console.log(`Записано в CSV: ${formatNum(s.written)}`);
  console.log(`Ошибок: ${s.errors}`);
  console.log(`Время выполнения: ${sec(main.seconds)} сек`);
  console.log(`Средняя скорость: ${formatNum(Math.round(s.generated / main.seconds))} записей/сек`);
  console.log(`Файл: students.csv (${formatSize(fs.statSync(CSV_FILE).size)})`);

  // ================= 2. Backpressure =================
  console.log('\n=== Демонстрация backpressure ===');
  console.log(`highWaterMark: source=${HWM.source}, validate/enrich/filter/format=${HWM.transform}, sink=${HWM.sink} (объектов), файл=${HWM.file} байт`);
  for (const line of main.sink.events) console.log(line);
  console.log(`Итого: источник приостанавливался ${main.source.pauses} раз(а) (push() вернул false), ` +
    `sink сообщал drain ${main.sink.drains} раз(а), запись в файл ждала drain ${main.sink.fileDrainWaits} раз(а)`);

  // ================= 3. Отмена по таймауту =================
  console.log('\n=== Отмена по таймауту ===');
  console.log('Запуск с таймаутом 1 сек (источник замедлен до 100 мс на порцию)...');
  const slow = await runPipeline({
    delayMs: 100, timeoutMs: 1000, outFile: CSV_TIMEOUT_FILE, total: TOTAL, errorLog: null, showProgress: false,
  });
  if (slow.aborted) {
    console.log('✖ Таймаут! Обработка отменена');
    errorLog.info('Таймаут: обработка отменена через 1 сек (AbortController)');
    const allClosed = Object.values(slow.named).every((st) => st.destroyed) && slow.sink.file.closed;
    console.log(`   состояние потоков: ${Object.entries(slow.named).map(([n, st]) => `${n}=${st.destroyed ? 'закрыт' : 'ОТКРЫТ'}`).join(', ')}, файл ${slow.sink.file.closed ? 'закрыт' : 'ОТКРЫТ'}`);
    if (allClosed) {
      console.log('✔ Все потоки корректно закрыты');
      console.log('✔ Ресурсы освобождены');
    } else {
      console.log('✖ Часть потоков осталась открытой!');
    }
    console.log(`   до отмены успели записать ${formatNum(slow.stats.written)} записей из ${formatNum(TOTAL)}`);
  } else {
    console.log('Таймаут не сработал: обработка завершилась быстрее 1 сек');
  }
  fs.rmSync(CSV_TIMEOUT_FILE, { force: true });                  // частичный файл нам не нужен

  // ================= 4. Async iterator =================
  console.log('\n=== Сравнение с async iterator ===');
  const alt = await runAsyncIterator({ delayMs: DELAY_MS, total: TOTAL, outFile: CSV_ASYNC_FILE });
  console.log(`[ASYNC] Обработано: ${formatNum(alt.stats.written)} записей за ${sec(alt.seconds)} сек`);
  console.log(`Скорость: ${formatNum(Math.round(TOTAL / alt.seconds))} записей/сек (pipeline(): ${formatNum(Math.round(TOTAL / main.seconds))} записей/сек)`);
  const same = fs.readFileSync(CSV_FILE).equals(fs.readFileSync(CSV_ASYNC_FILE));
  console.log(`Результат идентичен pipeline(): ${same ? 'да ✔' : 'НЕТ ✖'}`);
  console.log('pipeline() — декларативно, ошибки и отмена (signal) обрабатываются автоматически;');
  console.log('for await — обычный цикл, проще читать, но backpressure и закрытие файла приходится делать вручную.');

  // ================= 5. Файлы =================
  await errorLog.close();
  console.log('\nСодержимое students.csv:');
  console.log(head(CSV_FILE, 6));
  console.log('...');
  console.log('\nСодержимое errors.log:');
  console.log(head(ERROR_LOG, 6));
  console.log('...');
  console.log(`(всего строк в errors.log: ${fs.readFileSync(ERROR_LOG, 'utf8').trim().split('\n').length}, из них ошибок валидации: ${s.errors})`);
})().catch((err) => { console.error('Фатальная ошибка:', err); process.exitCode = 1; });
