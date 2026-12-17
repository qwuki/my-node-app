/**
 * Задание 2. Writable-поток, write() и backpressure.
 * Запуск: node stream-writable.js
 *
 * Writable-поток — приёмник данных. Реализуем _write(chunk, encoding, callback):
 * обработав чанк, обязательно вызываем callback() — тогда поток возьмёт следующий.
 *
 * Backpressure (обратное давление): write() возвращает false, когда во внутреннем буфере накопилось
 * не меньше highWaterMark байт. Это сигнал «притормози»: нужно дождаться события 'drain'.
 * Размер чанка считается в БАЙТАХ: кириллица в UTF-8 — 2 байта на символ.
 */
const { Writable } = require('stream');
const { once } = require('events');
const { GROUP, STUDENT } = require('./lib/config');

class SlowConsoleWriter extends Writable {
  constructor(options) {
    super(options);
    this.count = 0;
  }

  _write(chunk, encoding, callback) {
    console.log(`[WRITE] ${chunk.toString()}`);
    this.count++;
    setTimeout(callback, 150);        // имитация медленной обработки (запись на диск, сеть и т.п.)
  }
}

async function main() {
  console.log('=== Демонстрация Writable-потока ===');
  const writable = new SlowConsoleWriter({ highWaterMark: 16 });   // очень маленький буфер: 16 байт
  console.log(`highWaterMark = ${writable.writableHighWaterMark} байт\n`);

  writable.on('drain', () => console.log('[DRAIN] Буфер освобождён, продолжаем запись'));
  writable.on('finish', () => console.log('[FINISH] Все данные записаны'));
  writable.on('error', (err) => { console.error(`[ERROR] ${err.message}`); process.exitCode = 1; });

  // Много данных «быстро»: 4 строки из задания + короткие строки
  const lines = [
    `Группа: ${GROUP}`,
    `Студент: ${STUDENT}`,
    'Лабораторная работа: №21',
    'Тема: Потоки в Node.js',
    ...Array.from({ length: 6 }, (_, i) => `Строка ${i + 1}`),
  ];

  for (const line of lines) {
    const ok = writable.write(line);
    const size = `${writable.writableLength}/${writable.writableHighWaterMark} байт в буфере`;
    if (ok) {
      console.log(`write() вернул: true   (${size})`);
    } else {
      console.log(`write() вернул: false ← буфер переполнен!   (${size})`);
      await once(writable, 'drain');          // ждём освобождения буфера, только потом пишем дальше
    }
  }

  writable.end();                              // сообщаем, что данных больше не будет
  await once(writable, 'finish');
  console.log(`Всего записано: ${writable.count} чанков`);
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
