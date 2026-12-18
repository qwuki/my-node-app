const config = require('../config');

const ts = () => new Date().toISOString().replace('T', ' ').slice(0, 19);

module.exports = {
  info: (msg) => console.log(`[INFO] ${msg}`),
  error: (msg) => console.error(`[ERROR] ${msg}`),
  sql: (sql, ms) => {
    const text = sql.replace(/\s+/g, ' ').trim();
    const short = text.length > 120 ? text.slice(0, 117) + '...' : text;
    const time = ms === undefined ? '' : ` (${ms.toFixed(1)}ms)`;
    console.log(`[${ts()}] [${config.group}] ${short}${time}`);
  },
};
