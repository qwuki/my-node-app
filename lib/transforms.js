/** Transform-потоки конвейера (все в objectMode). Логика — в чистых функциях из students.js. */
const { Transform } = require('stream');
const { validateStudent, enrichStudent, isPassing, toCsvLine, CSV_HEADER } = require('./students');

/** Проверяет корректность данных. Некорректные записи отбрасываются и пишутся в errors.log. */
class ValidateTransform extends Transform {
  constructor({ stats, errorLog, highWaterMark = 100 }) {
    super({ objectMode: true, highWaterMark });
    this.stats = stats;
    this.errorLog = errorLog;
  }
  _transform(student, encoding, callback) {
    const problem = validateStudent(student);
    if (problem) {
      this.stats.errors++;
      if (this.errorLog) this.errorLog.validation(problem);
      return callback();                          // запись отброшена, поток продолжает работу
    }
    this.stats.validated++;
    callback(null, student);
  }
}

/** Добавляет вычисляемые поля (averageGrade). */
class EnrichTransform extends Transform {
  constructor({ stats, highWaterMark = 100 }) {
    super({ objectMode: true, highWaterMark });
    this.stats = stats;
  }
  _transform(student, encoding, callback) {
    this.stats.enriched++;
    callback(null, enrichStudent(student));
  }
}

/** Оставляет только студентов с оценкой > 3. */
class FilterTransform extends Transform {
  constructor({ stats, onProgress, highWaterMark = 100 }) {
    super({ objectMode: true, highWaterMark });
    this.stats = stats;
    this.onProgress = onProgress;
  }
  _transform(student, encoding, callback) {
    if (isPassing(student)) {
      this.stats.passed++;
      this.push(student);
    } else {
      this.stats.dropped++;
    }
    if (this.onProgress) this.onProgress();
    callback();
  }
}

/** Форматирует объект в строку CSV (первой строкой — заголовок). */
class FormatTransform extends Transform {
  constructor({ highWaterMark = 100 } = {}) {
    super({ objectMode: true, highWaterMark });
    this.headerWritten = false;
  }
  _writeHeader() {
    if (!this.headerWritten) { this.push(`${CSV_HEADER}\n`); this.headerWritten = true; }
  }
  _transform(student, encoding, callback) {
    this._writeHeader();
    callback(null, toCsvLine(student));
  }
  _flush(callback) {
    this._writeHeader();                          // даже если ни одна запись не прошла — заголовок будет
    callback();
  }
}

module.exports = { ValidateTransform, EnrichTransform, FilterTransform, FormatTransform };
