/**
 * Приёмник CsvFileSink (Writable): пишет CSV в файл, считает записи и ОБРАБАТЫВАЕТ BACKPRESSURE.
 *
 * Правило: если file.write() вернул false — нельзя вызывать callback(), пока файловый поток не
 * сообщит 'drain'. Тогда _write «зависает», буфер приёмника заполняется, и pipeline() автоматически
 * притормаживает все потоки выше по цепочке вплоть до источника.
 */
const fs = require('fs');
const { Writable } = require('stream');
const { once } = require('events');
const { CSV_HEADER } = require('./students');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CsvFileSink extends Writable {
  constructor({ filePath, stats, pauseEvery = 1000, pauseMs = 50, highWaterMark = 16, fileHighWaterMark = 1024, maxEvents = 3 }) {
    super({ objectMode: true, highWaterMark });
    this.file = fs.createWriteStream(filePath, { highWaterMark: fileHighWaterMark });
    this.file.on('error', (err) => this.destroy(err));
    this.stats = stats;
    this.pauseEvery = pauseEvery;
    this.pauseMs = pauseMs;
    this.maxEvents = maxEvents;
    this.events = [];                             // записанные моменты приостановки (для отчёта)
    this.fileDrainWaits = 0;                      // сколько раз ждали 'drain' файлового потока
    this.drains = 0;                              // сколько раз самому приёмнику выдавался 'drain'
    this._awaiting = null;
    this.on('drain', () => {
      this.drains++;
      if (this._awaiting && this.events.length < this.maxEvents * 3) {
        this.events.push(`[DRAIN] Продолжаем запись (после ${this._awaiting}-й записи)`);
      }
      this._awaiting = null;
    });
  }

  async _handle(line) {
    const isRecord = line !== `${CSV_HEADER}\n`;
    if (!this.file.write(line)) {                 // false -> буфер файла переполнен
      this.fileDrainWaits++;
      await once(this.file, 'drain');
    }
    if (!isRecord) return;
    this.stats.written++;

    // Имитация «медленного диска»: каждые N записей — пауза. За это время источник продолжает отдавать данные,
    // буферы всех потоков выше по цепочке заполняются, и pipeline() притормаживает источник (backpressure).
    if (this.stats.written % this.pauseEvery === 0) {
      await sleep(this.pauseMs);
      if (this.events.length < this.maxEvents * 3) {
        const full = this.writableNeedDrain || this.writableLength >= this.writableHighWaterMark;
        this.events.push(`[BACKPRESSURE] Writable ${full ? 'переполнен' : 'заполняется'} на ${this.stats.written}-й записи (в очереди ${this.writableLength}, highWaterMark ${this.writableHighWaterMark})`);
        this.events.push(`[BACKPRESSURE] Пауза ${this.pauseMs} мс`);
        this._awaiting = this.stats.written;
      }
    }
  }

  _write(line, encoding, callback) {
    this._handle(line).then(() => callback(), callback);
  }

  _final(callback) {
    this.file.end();
    this.file.once('close', callback);
  }

  _destroy(err, callback) {                       // отмена/ошибка: обязательно закрываем файл
    this.file.destroy();
    callback(err);
  }
}

module.exports = { CsvFileSink };
