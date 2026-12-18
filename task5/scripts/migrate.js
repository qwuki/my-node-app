// Применение/откат миграций: node task5/scripts/migrate.js up|down
const fs = require('fs');
const path = require('path');
const { connect, close } = require('../src/db');
const logger = require('../src/services/logger');

const DIR = path.join(__dirname, '..', 'migrations');
const files = () => fs.readdirSync(DIR).filter((f) => f.endsWith('.js')).sort();

async function ensureCollection(db) {
  await db.createCollection('migrations').catch((e) => { if (e.codeName !== 'NamespaceExists') throw e; });
}

async function up(db) {
  await ensureCollection(db);
  const done = new Set((await db.collection('migrations').find().toArray()).map((m) => m.name));
  let n = 0;
  for (const file of files()) {
    if (done.has(file)) continue;
    await require(path.join(DIR, file)).up(db);
    await db.collection('migrations').insertOne({ name: file, appliedAt: new Date() });
    logger.info(`Применена миграция: ${file}`);
    n++;
  }
  logger.info(`Готово, применено миграций: ${n}`);
}

async function down(db) {
  await ensureCollection(db);
  const last = await db.collection('migrations').find().sort({ appliedAt: -1 }).limit(1).next();
  if (!last) { logger.info('Откатывать нечего'); return; }
  await require(path.join(DIR, last.name)).down(db);
  await db.collection('migrations').deleteOne({ _id: last._id });
  logger.info(`Откат миграции: ${last.name}`);
}

(async () => {
  const db = await connect();
  try {
    if (process.argv[2] === 'down') await down(db);
    else await up(db);
  } catch (e) {
    logger.error('Ошибка миграции', { error: e.message });
    process.exitCode = 1;
  } finally {
    await close();
  }
})();
