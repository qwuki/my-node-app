/**
 * Данные студентов: генератор (Readable) и чистые функции валидации / обогащения / форматирования.
 * Генерация детерминирована: генератор случайных чисел «засевается» номером группы (seed = ББМО-01-23),
 * поэтому при каждом запуске получаются одни и те же 10000 записей.
 */
const { Readable } = require('stream');
const { GROUP } = require('./config');

// ---------- Псевдослучайные числа с seed ----------
function hashString(str) {                       // строка -> число (хеш FNV-1a)
  let h = 2166136261;
  for (const ch of str) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MALE = ['Александр', 'Алексей', 'Андрей', 'Антон', 'Артём', 'Дмитрий', 'Иван', 'Максим', 'Михаил', 'Сергей', 'Николай', 'Егор'];
const FEMALE = ['Анна', 'Алёна', 'Александра', 'Екатерина', 'Мария', 'Ольга', 'Наталья', 'Елена', 'Дарья', 'Анастасия', 'Софья', 'Виктория'];
const SURNAMES = ['Иванов', 'Петров', 'Сидоров', 'Смирнов', 'Кузнецов', 'Попов', 'Соколов', 'Лебедев', 'Козлов', 'Новиков', 'Морозов', 'Волков'];

const INVALID_RATE = 0.0013;                     // ~0,13% записей намеренно портим (≈13 из 10000)

// ---------- Источник данных (Readable, objectMode) ----------
class StudentSource extends Readable {
  /**
   * @param {object} o
   * @param {number} [o.total=10000]      сколько объектов сгенерировать
   * @param {number} [o.batchSize=100]    порция за один вызов _read
   * @param {number} [o.delayMs=0]        имитация медленного источника: пауза перед каждой порцией
   * @param {number} [o.highWaterMark=200] размер буфера (в объектах)
   * @param {string} [o.seed=GROUP]       seed генератора
   * @param {object} [o.stats]            общие счётчики
   */
  constructor({ total = 10000, batchSize = 100, delayMs = 0, highWaterMark = 200, seed = GROUP, stats = {} } = {}) {
    super({ objectMode: true, highWaterMark });
    this.total = total;
    this.batchSize = batchSize;
    this.delayMs = delayMs;
    this.stats = stats;
    this.rand = mulberry32(hashString(seed));
    this.generated = 0;
    this.pauses = 0;                              // сколько раз push() вернул false (буфер полон -> backpressure)
    this.timer = null;
  }

  _nextStudent() {
    const r = this.rand;
    const female = r() < 0.5;
    const id = ++this.generated;
    const student = {
      id,
      name: female
        ? `${SURNAMES[Math.floor(r() * SURNAMES.length)]}а ${FEMALE[Math.floor(r() * FEMALE.length)]}`
        : `${SURNAMES[Math.floor(r() * SURNAMES.length)]} ${MALE[Math.floor(r() * MALE.length)]}`,
      group: GROUP,
      course: 1 + Math.floor(r() * 4),
      grade: Math.round((2.2 + r() * 2.8) * 10) / 10,      // 2.2 … 5.0
    };
    if (r() < INVALID_RATE) {                      // «битая» запись
      const kind = Math.floor(r() * 4);
      if (kind === 0) student.name = '';
      else if (kind === 1) student.grade = 'n/a';
      else if (kind === 2) student.grade = 7.5;
      else student.course = 9;
    }
    return student;
  }

  _read() {
    if (this.generated >= this.total) { this.push(null); return; }
    const produceBatch = () => {
      const n = Math.min(this.batchSize, this.total - this.generated);
      let ok = true;
      for (let i = 0; i < n; i++) ok = this.push(this._nextStudent());
      if (!ok) this.pauses++;                      // буфер заполнен: дальше _read вызовут только когда потребитель освободит место
      if (this.stats) this.stats.generated = this.generated;
    };
    if (this.delayMs > 0) this.timer = setTimeout(produceBatch, this.delayMs);
    else produceBatch();
  }

  _destroy(err, callback) {                        // освобождаем ресурсы при отмене/ошибке
    clearTimeout(this.timer);
    callback(err);
  }
}

// ---------- Чистые функции (используются и потоками, и async-вариантом) ----------
/** @returns {string|null} текст ошибки валидации или null, если запись корректна */
function validateStudent(s) {
  if (!Number.isInteger(s.id)) return `id=${s.id}, некорректный id`;
  if (typeof s.name !== 'string' || s.name.trim() === '') return `id=${s.id}, отсутствует name`;
  if (typeof s.group !== 'string' || s.group.trim() === '') return `id=${s.id}, отсутствует group`;
  if (!Number.isInteger(s.course) || s.course < 1 || s.course > 4) return `id=${s.id}, некорректный course`;
  if (typeof s.grade !== 'number' || Number.isNaN(s.grade) || s.grade < 1 || s.grade > 5) return `id=${s.id}, некорректный grade`;
  return null;
}

/** Добавляет вычисляемое поле averageGrade: среднее текущей оценки и оценки за прошлый семестр (синтетической) */
function enrichStudent(s) {
  const previousGrade = 2 + ((s.id * 37) % 31) / 10;           // 2.0 … 5.0, детерминированно от id
  return { ...s, averageGrade: Math.round(((s.grade + previousGrade) / 2) * 10) / 10 };
}

const isPassing = (s) => s.grade > 3;

const CSV_HEADER = 'id,name,group,course,grade,averageGrade';
const csvCell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const toCsvLine = (s) => [s.id, s.name, s.group, s.course, s.grade, s.averageGrade].map(csvCell).join(',') + '\n';

module.exports = { StudentSource, validateStudent, enrichStudent, isPassing, toCsvLine, CSV_HEADER };
