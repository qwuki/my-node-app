/**
 * Задание 3. pipe() и pipeline(): безопасность и очистка ресурсов.
 * Запуск: node stream-pipe.js
 *
 * pipe()     — соединяет потоки, но ОШИБКИ не пробрасывает: если источник упал, получатель остаётся
 *              открытым (дескриптор файла, память) — приходится закрывать вручную.
 * pipeline() — при ошибке в любом потоке уничтожает ВСЕ потоки цепочки и вызывает один общий колбэк.
 */
const fs = require('fs');
const path = require('path');
const { Transform, pipeline } = require('stream');
const { once } = require('events');

const DATA_DIR = path.join(__dirname, 'data');
const rel = (p) => path.relative(__dirname, p).replace(/\\/g, '/');
const file = (name) => path.join(DATA_DIR, name);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const INPUT = file('input.txt');
const MISSING = file('missing.txt');                 // такого файла нет — будем читать «в никуда»

/** Создаёт input.txt размером ровно 1024 байта (если его ещё нет) */
function ensureInput() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(INPUT)) return;
  let text = '';
  let n = 1;
  for (;;) {
    const line = `Строка ${String(n).padStart(2, '0')}: потоки позволяют обрабатывать данные по частям.\n`;
    if (Buffer.byteLength(text + line) > 1024) break;
    text += line;
    n++;
  }
  const rest = 1024 - Buffer.byteLength(text);        // добиваем до ровно 1024 байт латиницей
  if (rest > 0) text += '.'.repeat(rest - 1) + '\n';
  fs.writeFileSync(INPUT, text);
}

/** Преобразование в ВЕРХНИЙ РЕГИСТР */
class UpperCase extends Transform {
  _transform(chunk, enc, cb) { cb(null, chunk.toString().toUpperCase()); }
}

/** Разворот каждой строки задом наперёд (с учётом того, что строка может прийти двумя чанками) */
class ReverseLines extends Transform {
  constructor() { super(); this.tail = ''; }
  _transform(chunk, enc, cb) {
    const lines = (this.tail + chunk.toString()).split('\n');
    this.tail = lines.pop();                           // последняя (возможно неполная) строка ждёт следующий чанк
    cb(null, lines.map((l) => [...l].reverse().join('')).join('\n') + (lines.length ? '\n' : ''));
  }
  _flush(cb) { cb(null, [...this.tail].reverse().join('')); }
}

const sizeOf = (p) => fs.statSync(p).size;
const head = (p, n = 3) => fs.readFileSync(p, 'utf8').split('\n').slice(0, n).join('\n');

// ---------- 1. pipe(): успех ----------
async function pipeSuccess() {
  console.log('=== Демонстрация pipe() ===');
  const out = file('output-pipe.txt');
  console.log(`Чтение: ${rel(INPUT)}`);
  console.log(`Запись: ${rel(out)}`);
  const src = fs.createReadStream(INPUT);
  const dest = fs.createWriteStream(out);
  src.pipe(dest);
  await once(dest, 'finish');
  console.log('✔ Копирование завершено');
  console.log(`Размер: ${sizeOf(out)} байт`);
  console.log(`Содержимое совпадает с оригиналом: ${fs.readFileSync(INPUT).equals(fs.readFileSync(out)) ? 'да ✔' : 'НЕТ ✖'}`);
}

// ---------- 2. pipe(): ошибка ----------
async function pipeError() {
  console.log('\n=== Демонстрация pipe() с ошибкой ===');
  const out = file('output-pipe-error.txt');
  console.log(`Чтение: ${rel(MISSING).replace(/^data\//, '')}`);
  const src = fs.createReadStream(MISSING);
  const dest = fs.createWriteStream(out);
  src.pipe(dest);

  const [err] = await once(src, 'error');             // ошибку источника надо ловить самим
  console.log(`✖ Ошибка: ${err.message}`);
  await sleep(100);                                    // даём время на возможное закрытие

  // Проверяем РЕАЛЬНОЕ состояние получателя
  console.log(`   dest.destroyed = ${dest.destroyed}, dest.closed = ${dest.closed}, dest.writable = ${dest.writable}`);
  if (!dest.destroyed) {
    console.log('⚠ Внимание: pipe() не закрыл целевой поток!');
    console.log('⚠ Возможна утечка памяти (открытый файловый дескриптор).');
  }
  dest.destroy();                                      // закрываем вручную, чтобы не оставлять утечку после демонстрации
  await once(dest, 'close');
  console.log('   (закрыли вручную: dest.destroy())');
}

// ---------- 3. pipeline(): успех ----------
function pipelineSuccess() {
  return new Promise((resolve) => {
    console.log('\n=== Демонстрация pipeline() ===');
    const out = file('output-pipeline.txt');
    console.log(`Чтение: ${rel(INPUT)}`);
    console.log(`Запись: ${rel(out)}`);
    const src = fs.createReadStream(INPUT);
    const dest = fs.createWriteStream(out);
    // Единый колбэк: вызывается и при успехе, и при ошибке
    pipeline(src, dest, (err) => {
      if (err) console.log(`✖ Ошибка: ${err.message}`);
      else {
        console.log('✔ Копирование завершено');
        console.log(`Содержимое совпадает с оригиналом: ${fs.readFileSync(INPUT).equals(fs.readFileSync(out)) ? 'да ✔' : 'НЕТ ✖'}`);
      }
      resolve();
    });
  });
}

// ---------- 4. pipeline(): ошибка ----------
function pipelineError() {
  return new Promise((resolve) => {
    console.log('\n=== Демонстрация pipeline() с ошибкой ===');
    const out = file('output-pipeline-error.txt');
    console.log(`Чтение: ${rel(MISSING).replace(/^data\//, '')}`);
    const src = fs.createReadStream(MISSING);
    const dest = fs.createWriteStream(out);
    pipeline(src, dest, async (err) => {
      console.log(`✖ Ошибка: ${err.message}`);
      if (!dest.closed) await once(dest, 'close');
      console.log(`   src.destroyed = ${src.destroyed}, dest.destroyed = ${dest.destroyed}, dest.closed = ${dest.closed}`);
      if (src.destroyed && dest.destroyed && dest.closed) {
        console.log('✔ Все потоки автоматически закрыты');
        console.log('✔ Утечек нет');
      }
      resolve();
    });
  });
}

// ---------- 5. Цепочка: source.pipe(t1).pipe(t2).pipe(dest) ----------
async function chain() {
  console.log('\n=== Цепочка потоков ===');
  const out = file('output-chain.txt');
  console.log('input.txt → uppercase → reverse → output-chain.txt');
  const dest = fs.createWriteStream(out);
  fs.createReadStream(INPUT, { encoding: 'utf8' })
    .pipe(new UpperCase())
    .pipe(new ReverseLines())
    .pipe(dest);
  await once(dest, 'finish');
  console.log('✔ Обработка завершена');
}

function showOutputs() {
  console.log('\n=== Содержимое выходных файлов (первые 3 строки) ===');
  for (const name of ['input.txt', 'output-pipe.txt', 'output-pipeline.txt', 'output-chain.txt']) {
    console.log(`--- ${name} (${sizeOf(file(name))} байт) ---`);
    console.log(head(file(name)));
  }
}

(async () => {
  ensureInput();
  await pipeSuccess();
  await pipeError();
  await pipelineSuccess();
  await pipelineError();
  await chain();
  showOutputs();
})().catch((err) => { console.error(err); process.exitCode = 1; });
