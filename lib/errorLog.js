/** Лог ошибок errors.log: формат «[дата] [группа] сообщение». Запись — потоком. */
const fs = require('fs');
const { once } = require('events');
const { GROUP } = require('./config');

const pad = (n) => String(n).padStart(2, '0');
function stamp(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

class ErrorLog {
  constructor(filePath) {
    this.stream = fs.createWriteStream(filePath, { flags: 'w' });
    this.stream.on('error', (e) => console.error(`Не удалось писать в лог: ${e.message}`));
    this.count = 0;
  }
  _line(text) {
    this.count++;
    this.stream.write(`[${stamp()}] [${GROUP}] ${text}\n`);
  }
  validation(problem) { this._line(`Ошибка валидации: ${problem}`); }
  stream_(name, err) { this._line(`Ошибка потока ${name}: ${err.message}`); }
  info(text) { this._line(text); }
  async close() {
    this.stream.end();
    await once(this.stream, 'close');
  }
}

module.exports = { ErrorLog };
