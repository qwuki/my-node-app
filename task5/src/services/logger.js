// JSON-логи (structured logging).
const config = require('../../../config');

function write(level, msg, extra = {}) {
  console.log(JSON.stringify({ ts: new Date().toISOString(), level, msg, group: config.group, ...extra }));
}

module.exports = {
  info: (msg, extra) => write('info', msg, extra),
  warn: (msg, extra) => write('warn', msg, extra),
  error: (msg, extra) => write('error', msg, extra),
  http: (method, path, status, ms) => write('http', 'request', { method, path, status, ms }),
};
