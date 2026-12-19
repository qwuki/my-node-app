const mysql = require('mysql2/promise');
const baseConfig = require('../config');

// node task1/mysql-connect.js --bad-password  -> демонстрация ER_ACCESS_DENIED_ERROR
const config = process.argv.includes('--bad-password')
  ? { ...baseConfig, password: 'wrong_password' }
  : baseConfig;

function explainError(err) {
  switch (err.code) {
    case 'ECONNREFUSED':
      return `Сервер недоступен: ${config.host}:${config.port}`;
    case 'ER_ACCESS_DENIED_ERROR':
      return `Неверный логин или пароль для пользователя ${config.user}`;
    case 'ER_BAD_DB_ERROR':
      return `База данных ${config.database} не существует`;
    default:
      return err.message;
  }
}

const INFO_SQL = 'SELECT VERSION() AS version, DATABASE() AS db, CURRENT_USER() AS usr';

async function singleConnection() {
  console.log('=== Одиночное соединение ===');
  let conn;
  try {
    conn = await mysql.createConnection(config); // одно TCP-соединение
    console.log('✔ Подключение установлено');
    const [[info]] = await conn.query(INFO_SQL);
    console.log(`Версия MySQL: ${info.version}`);
    console.log(`Текущая БД: ${info.db}`);
    console.log(`Пользователь: ${info.usr}`);
  } catch (err) {
    console.error(`✖ [${err.code}] ${explainError(err)}`);
    throw err;
  } finally {
    if (conn) {
      await conn.end();
      console.log('✖ Соединение закрыто');
    }
  }
}

async function poolDemo() {
  console.log('\n=== Пул соединений ===');
  const pool = mysql.createPool({
    ...config,
    connectionLimit: 10,
    waitForConnections: true,
    queueLimit: 0,
  });
  try {
    // pool.query сам берёт соединение и возвращает его в пул
    const [[info]] = await pool.query(INFO_SQL);
    console.log('✔ Пул создан (лимит: 10)');
    console.log(`Версия MySQL: ${info.version}`);
    console.log(`Текущая БД: ${info.db}`);

    // 10 параллельных запросов заставляют пул открыть все 10 соединений
    await Promise.all(Array.from({ length: 10 }, () => pool.query('SELECT SLEEP(0.2)')));
    const opened = pool.pool._allConnections ? pool.pool._allConnections.length : 10;
    console.log(`Соединений в пуле: ${opened}`);
    console.log('✔ Пул готов к работе');
  } catch (err) {
    console.error(`✖ [${err.code}] ${explainError(err)}`);
    throw err;
  } finally {
    await pool.end(); // в реальном приложении пул остаётся открытым; здесь закрываем, чтобы скрипт завершился
  }
}

(async () => {
  try {
    await singleConnection();
    await poolDemo();
  } catch {
    process.exitCode = 1;
  }
})();
