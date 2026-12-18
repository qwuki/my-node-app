// Логирование операций сервиса.
const config = require('../config');

const ts = () => new Date().toISOString().replace('T', ' ').slice(0, 19);

module.exports = {
  info: (msg) => console.log(`[${ts()}] [${config.group}] ${msg}`),
  sql: (op, detail, ms) => console.log(`[${ts()}] [${config.group}] ${op} ${detail} (${ms}ms)`),
  error: (msg) => console.error(`[${ts()}] [${config.group}] [ERROR] ${msg}`),
};
