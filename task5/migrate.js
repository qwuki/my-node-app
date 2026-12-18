const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const config = require('./config');
const logger = require('./services/logger');

const DIR = path.join(__dirname, 'migrations');
const readFiles = () => fs.readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort();
const statements = (sql) => sql.split(';').map((s) => s.trim()).filter(Boolean);

function parse(file) {
  const [up, down = ''] = fs.readFileSync(path.join(DIR, file), 'utf8').split(/^-- DOWN\s*$/m);
  return { up: statements(up), down: statements(down) };
}

async function ensureTable(conn) {
  await conn.query(`CREATE TABLE IF NOT EXISTS migrations (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(255) NOT NULL UNIQUE,
    applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB`);
}

async function migrateUp(conn) {
  await ensureTable(conn);
  const [applied] = await conn.query('SELECT name FROM migrations');
  const done = new Set(applied.map((r) => r.name));
  let count = 0;
  for (const file of readFiles()) {
    if (done.has(file)) continue;
    for (const sql of parse(file).up) await conn.query(sql);
    await conn.query('INSERT INTO migrations (name) VALUES (?)', [file]);
    logger.info(`Применена миграция: ${file}`);
    count++;
  }
  return count;
}

async function migrateDown(conn) {
  await ensureTable(conn);
  const [rows] = await conn.query('SELECT name FROM migrations ORDER BY id DESC LIMIT 1');
  if (!rows.length) { logger.info('Откатывать нечего'); return 0; }
  const { name } = rows[0];
  for (const sql of parse(name).down) await conn.query(sql);
  await conn.query('DELETE FROM migrations WHERE name = ?', [name]);
  logger.info(`Откат миграции: ${name}`);
  return 1;
}

module.exports = { migrateUp, migrateDown };

if (require.main === module) {
  (async () => {
    const conn = await mysql.createConnection(config.db);
    try {
      const direction = process.argv[2] === 'down' ? migrateDown : migrateUp;
      const n = await direction(conn);
      logger.info(`Готово, затронуто миграций: ${n}`);
    } catch (e) {
      logger.error(`[${e.code}] ${e.message}`);
      process.exitCode = 1;
    } finally {
      await conn.end();
    }
  })();
}
