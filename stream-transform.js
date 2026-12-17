/**
 * Задание 4. Transform-потоки, Object Mode и асинхронные итераторы.
 * Запуск: node stream-transform.js
 *
 * Transform — это Duplex-поток (и читаем, и пишем), который преобразует данные «на лету».
 * Реализуем _transform(chunk, encoding, callback): результат отдаём через callback(null, data)
 * или this.push(data); чтобы отбросить элемент — вызываем callback() без данных.
 *
 * objectMode: true — потоки передают произвольные JS-значения (объекты, строки целиком) вместо Buffer.
 * Каждая запись = один «чанк», потоки их не склеивают. highWaterMark в этом режиме считается в объектах.
 */
const { Readable, Writable, Transform } = require('stream');
const { pipeline } = require('stream/promises');
const { once } = require('events');
const util = require('util');
const { GROUP } = require('./lib/config');

const PREFIX = '[BBMO-01-23]';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const show = (obj) => util.inspect(obj, { breakLength: Infinity });

// ======================= Transform-потоки =======================

/** 1. Принимает строки, переводит в верхний регистр, добавляет префикс */
class UpperCaseTransform extends Transform {
  constructor(options) {
    super({ objectMode: true, ...options });   // objectMode: каждая строка остаётся отдельным чанком
  }
  _transform(line, encoding, callback) {
    const out = `${PREFIX} ${String(line).toUpperCase()}`;
    this.emit('item', { in: line, out });
    callback(null, out);
  }
}

/** 2. Принимает текст с JSON-объектами (по одному на строку), отдаёт ОБЪЕКТЫ.
 *     Входная сторона — обычная (текст/Buffer), выходная — objectMode. */
class JsonParserTransform extends Transform {
  constructor(options) {
    super({ readableObjectMode: true, ...options });
    this.tail = '';                             // неполная последняя строка ждёт следующего чанка
    this.parsed = 0;
    this.invalid = 0;
  }
  _parseLine(line) {
    if (!line.trim()) return;
    try {
      this.push(JSON.parse(line));
      this.parsed++;
    } catch {
      this.invalid++;                           // плохая строка не должна ронять весь поток
      this.emit('invalid', line);
    }
  }
  _transform(chunk, encoding, callback) {
    const lines = (this.tail + chunk.toString()).split('\n');
    this.tail = lines.pop();
    lines.forEach((l) => this._parseLine(l));
    callback();
  }
  _flush(callback) {
    this._parseLine(this.tail);
    callback();
  }
}

/** 3. Пропускает только объекты, удовлетворяющие условию */
class FilterTransform extends Transform {
  constructor(predicate, options) {
    super({ objectMode: true, ...options });
    this.predicate = predicate;
    this.passed = 0;
    this.dropped = 0;
  }
  _transform(item, encoding, callback) {
    const ok = this.predicate(item);
    if (ok) { this.passed++; this.emit('item', { in: item, kept: true }); this.push(item); }
    else { this.dropped++; this.emit('item', { in: item, kept: false }); }
    callback();                                 // без данных — элемент отброшен
  }
}

/** Вспомогательный Writable в objectMode: собирает всё, что пришло */
class CollectWriter extends Writable {
  constructor(onItem) {
    super({ objectMode: true });
    this.items = [];
    this.onItem = onItem;
  }
  _write(item, encoding, callback) {
    this.items.push(item);
    if (this.onItem) this.onItem(item);
    callback();
  }
}

// ======================= Демонстрации =======================

async function demoUpperCase() {
  console.log('=== Демонстрация Transform-потока ===');
  const upper = new UpperCaseTransform();
  for (const input of ['группа ббмо-01-23', 'студент лискович']) {
    console.log(`Вход: "${input}"`);
    upper.write(input);
    const [output] = await once(upper, 'data');
    console.log(`Выход: "${output}"`);
  }
  upper.end();
}

const STUDENTS = [
  { id: 1, name: 'Иван', group: 'ББМО-01-23' },
  { id: 2, name: 'Мария', group: 'ББМО-02-23' },
  { id: 3, name: 'Петр', group: 'ББМО-01-23' },
];

async function demoJsonParser() {
  console.log('\n=== Демонстрация JsonParserTransform ===');
  const text = [...STUDENTS.map((s) => JSON.stringify(s)), '{это не JSON}'].join('\n') + '\n';
  const parser = new JsonParserTransform();
  parser.on('invalid', (line) => console.log(`[JSON] ⚠ пропущена некорректная строка: ${line}`));
  // Текст подаём маленькими кусочками, чтобы показать, что строки собираются из чанков
  const pieces = text.match(/.{1,25}/gs);
  const reader = Readable.from(pieces, { objectMode: false });
  const writer = new CollectWriter((o) => console.log(`[JSON] строка → объект ${show(o)}  (typeof: ${typeof o})`));
  await pipeline(reader, parser, writer);
  console.log(`Разобрано объектов: ${parser.parsed}, некорректных строк: ${parser.invalid}`);
}

async function demoObjectMode() {
  console.log('\n=== Демонстрация Object Mode ===');
  // Readable в objectMode генерирует ОБЪЕКТЫ (не строки и не Buffer)
  const source = Readable.from(STUDENTS);
  const received = new CollectWriter((o) => console.log(`[OBJECT] ${show(o)}`));
  await pipeline(source, received);

  console.log('После фильтрации (только ББМО-01-23):');
  const filter = new FilterTransform((s) => s.group === GROUP);
  const filtered = new CollectWriter((o) => console.log(`[OBJECT] ${show(o)}`));
  await pipeline(Readable.from(STUDENTS), filter, filtered);
  console.log(`Прошло фильтр: ${filter.passed}, отброшено: ${filter.dropped}`);
}

async function demoAsyncIterator() {
  console.log('\n=== Демонстрация async iterator ===');
  async function* generate() {
    for (let i = 1; i <= 3; i++) { await sleep(250); yield `Данные ${i}`; }
  }

  // for await: императивный стиль — обычный цикл, try/catch, break, await внутри
  let n = 0;
  for await (const chunk of Readable.from(generate())) {
    n++;
    console.log(`[ASYNC] Получен чанк ${n}: "${chunk}"`);
  }
  console.log('[ASYNC] Поток завершён');

  // Тот же результат через pipe(): декларативный стиль — подписка на события
  await new Promise((resolve) => {
    let k = 0;
    const out = new Writable({
      objectMode: true,
      write(chunk, enc, cb) { k++; console.log(`[PIPE]  Получен чанк ${k}: "${chunk}"`); cb(); },
    });
    out.on('finish', resolve);
    Readable.from(generate()).pipe(out);
  });
  console.log('Сравнение: for await — обычный цикл (удобны try/catch, break, await внутри тела);');
  console.log('           pipe() — декларативная цепочка, но ошибки нужно ловить на каждом потоке.');
}

async function demoChain() {
  console.log('\n=== Цепочка Transform ===');
  console.log('Читаем → UpperCase → Filter → Записываем');
  // 10 строк: 7 из группы ббмо-01-23 и 3 из других групп
  const groups = ['ббмо-01-23', 'ббмо-01-23', 'ббмо-02-23', 'ббмо-01-23', 'ббмо-01-23',
    'ббмо-03-23', 'ббмо-01-23', 'ббмо-01-23', 'ббмо-04-23', 'ббмо-01-23'];
  const lines = groups.map((g, i) => `студент ${i + 1} группа ${g}`);

  const upper = new UpperCaseTransform();
  const filter = new FilterTransform((line) => line.includes('ББМО-01-23'));
  let shown = 0;
  upper.on('item', ({ in: i, out }) => { if (shown < 3) console.log(`      вход:      "${i}"\n     UpperCase: "${out}"`); });
  filter.on('item', ({ in: i, kept }) => { if (shown++ < 3) console.log(`     Filter:    ${kept ? '✔ оставлено' : '✖ отброшено'}`); });

  const writer = new CollectWriter();
  await pipeline(Readable.from(lines), upper, filter, writer);
  console.log(`✔ Обработано ${lines.length} строк, отфильтровано ${filter.passed} (прошли фильтр), отброшено ${filter.dropped}`);
}

(async () => {
  await demoUpperCase();
  await demoJsonParser();
  await demoObjectMode();
  await demoAsyncIterator();
  await demoChain();
})().catch((err) => { console.error(err); process.exitCode = 1; });
