/** Мониторинг: прогресс-бар, скорость обработки, форматирование размеров и времени. */
const BAR_WIDTH = 20;

class Monitor {
  /**
   * @param {object} o
   * @param {number} o.total      сколько записей всего
   * @param {object} o.stats      общие счётчики
   * @param {object} [o.out]      поток вывода (по умолчанию stdout)
   */
  constructor({ total, stats, out = process.stdout }) {
    this.total = total;
    this.stats = stats;
    this.out = out;
    this.tty = Boolean(out.isTTY);                // в настоящем терминале — живая строка (\r), иначе — строки каждые 20%
    this.startedAt = process.hrtime.bigint();
    this.lastPercent = -1;
    this.lastLine = '';
  }

  elapsedSec() { return Number(process.hrtime.bigint() - this.startedAt) / 1e9; }

  /** Сколько записей уже полностью прошли конвейер (в т.ч. отброшенные валидацией/фильтром) */
  done() { return this.stats.passed + this.stats.dropped + this.stats.errors; }

  rate() { return Math.round(this.done() / Math.max(this.elapsedSec(), 0.001)); }

  _line() {
    const percent = Math.min(100, Math.floor((this.done() / this.total) * 100));
    const filled = Math.round((percent / 100) * BAR_WIDTH);
    const bar = '█'.repeat(filled) + '░'.repeat(BAR_WIDTH - filled);
    return { percent, text: `[PROGRESS] ${bar} ${String(percent).padStart(3)}% | ${this.done()}/${this.total} | ${this.rate()} записей/сек` };
  }

  /** Вызывается на каждую обработанную запись; перерисовывает только при смене процента */
  tick() {
    const { percent, text } = this._line();
    if (percent === this.lastPercent) return;
    this.lastPercent = percent;
    if (this.tty) {
      this.lastLine = text;
      this.out.write(`\r${text}`);
    } else if (percent > 0 && percent % 20 === 0) {
      this.out.write(`${text}\n`);
    }
  }

  /** Принудительно показать итоговые 100% и перейти на новую строку */
  finish() {
    const { text } = this._line();
    if (this.tty) this.out.write(`\r${text}\n`);
    else if (this.lastPercent !== 100) this.out.write(`${text}\n`);
  }

  /** Обычное сообщение, не ломающее живую строку прогресса */
  print(message) {
    if (this.tty && this.lastLine) this.out.write('\r\x1b[K');
    this.out.write(`${message}\n`);
  }
}

function formatSize(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} МБ`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${bytes} байт`;
}

const formatNum = (n) => Number(n).toLocaleString('ru-RU').replace(/\u00a0/g, ' ');

module.exports = { Monitor, formatSize, formatNum };
