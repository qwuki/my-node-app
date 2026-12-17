/**
 * Задание 1. Простой Readable-поток и чтение в flowing-режиме.
 * Запуск: node stream-readable.js
 *
 * Readable-поток — источник данных. Мы наследуемся от stream.Readable и реализуем метод _read(size):
 * Node вызывает его, когда потребителю нужны данные; в ответ мы вызываем this.push(chunk).
 * push(null) — сигнал «данных больше нет» (событие end).
 */
const { Readable } = require('stream');
const { GROUP, STUDENT } = require('./lib/config');

class GroupInfoStream extends Readable {
  constructor(options) {
    super(options);
    this.parts = [
      `Группа: ${GROUP}`,
      `Студент: ${STUDENT}`,
      'Лабораторная работа: №21',
      'Тема: Потоки в Node.js',
    ];
    this.index = 0;
  }

  /** @param {number} size рекомендуемое число байт (здесь не используется) */
  _read(size) {
    // Имитируем «медленный» источник: каждая порция приходит через 300 мс.
    // Благодаря этому хорошо видно, что данные поступают ЧАСТЯМИ (чанками), а не все сразу.
    setTimeout(() => {
      if (this.index < this.parts.length) {
        this.push(this.parts[this.index++]);   // отдаём следующий чанк
      } else {
        this.push(null);                        // конец потока
      }
    }, 300);
  }
}

console.log('=== Демонстрация Readable-потока ===');

const readable = new GroupInfoStream();
readable.setEncoding('utf8');                   // получать строки, а не Buffer

const startedAt = Date.now();
let chunks = 0;
let totalBytes = 0;

// Подписка на событие 'data' переводит поток в flowing-режим (данные текут автоматически)
readable.on('data', (chunk) => {
  chunks++;
  const bytes = Buffer.byteLength(chunk);
  totalBytes += bytes;
  console.log(`[CHUNK ${chunks}] ${chunk}   (+${Date.now() - startedAt} мс, ${bytes} байт)`);
});

readable.on('end', () => {
  console.log('[END] Поток завершён');
  console.log(`Всего получено чанков: ${chunks}`);
  console.log(`Общий размер данных: ${totalBytes} байт`);
});

readable.on('error', (err) => {
  console.error(`[ERROR] ${err.message}`);
  process.exitCode = 1;
});

readable.on('close', () => console.log('[CLOSE] Ресурсы потока освобождены'));
