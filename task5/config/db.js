const mysql = require('mysql2/promise');
const config = require('./index');
const logger = require('../services/logger');
const { metrics } = require('../services/metrics');

function createPool() {
  const pool = mysql.createPool(config.db);
  pool.pool.on('error', (err) => logger.error(`Ошибка пула: ${err.code}`));
  return pool;
}

// Обёртка: логирует каждый SQL и собирает метрики. Возвращает только rows/ResultSetHeader.
async function run(target, sql, params = []) {
  const start = process.hrtime.bigint();
  metrics.queries++;
  try {
    const [result] = await target.query(sql, params);
    return result;
  } catch (err) {
    metrics.errors++;
    throw err;
  } finally {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    metrics.totalTime += ms;
    logger.sql(sql, ms);
  }
}

function createDb(pool) {
  const db = {
    pool,
    query: (sql, params) => run(pool, sql, params),

    async getConnection() {
      const conn = await pool.getConnection();
      return {
        query: (sql, params) => run(conn, sql, params),
        async begin() { await conn.beginTransaction(); logger.sql('BEGIN TRANSACTION'); },
        async commit() { await conn.commit(); logger.sql('COMMIT'); },
        async rollback() { await conn.rollback(); logger.sql('ROLLBACK'); },
        release: () => conn.release(),
      };
    },

    // BEGIN -> fn -> COMMIT | ROLLBACK, release всегда в finally
    async transaction(fn) {
      const conn = await db.getConnection();
      try {
        await conn.begin();
        const result = await fn(conn);
        await conn.commit();
        return result;
      } catch (err) {
        await conn.rollback();
        err.transaction = 'rolled back';
        throw err;
      } finally {
        conn.release();
      }
    },
  };
  return db;
}

module.exports = { createPool, createDb };
