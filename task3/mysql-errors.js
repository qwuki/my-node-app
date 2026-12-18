const mysql = require('mysql2/promise');
const config = require('../config');

const pool = mysql.createPool({ ...config, connectionLimit: 10 });
const mb = (b) => (b / 1024 / 1024).toFixed(0);

async function expectError(label, fn) {
  try {
    await fn();
    console.log(`[${label}] ошибка не возникла (неожиданно)`);
  } catch (err) {
    return err;
  }
}

async function errorsDemo() {
  console.log('=== Демонстрация ошибок ===');

  // 1. Сеть: несуществующий порт
  let err = await expectError('net', () =>
    mysql.createConnection({ ...config, port: 9999, connectTimeout: 3000 }));
  if (err) console.log(`[${err.code}] Сервер недоступен: ${config.host}:9999`);

  // 2. Аутентификация
  err = await expectError('auth', () =>
    mysql.createConnection({ ...config, password: 'wrong_password' }));
  if (err) console.log(`[${err.code}] Неверный пароль для пользователя ${config.user}`);

  // 3. Синтаксис
  err = await expectError('syntax', () => pool.query('SELECT * FRM students'));
  if (err) console.log(`[${err.code}] Синтаксическая ошибка: SELECT * FRM students`);

  // Подготовка тестовых таблиц
  await pool.query('DROP TABLE IF EXISTS err_child');
  await pool.query('DROP TABLE IF EXISTS err_demo');
  await pool.query(`CREATE TABLE err_demo (
      id INT PRIMARY KEY AUTO_INCREMENT,
      name VARCHAR(50) NOT NULL,
      email VARCHAR(100) UNIQUE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  await pool.query(`CREATE TABLE err_child (
      id INT PRIMARY KEY AUTO_INCREMENT,
      parent_id INT NOT NULL,
      FOREIGN KEY (parent_id) REFERENCES err_demo(id)) ENGINE=InnoDB`);
  await pool.query("INSERT INTO err_demo (id, name, email) VALUES (1, 'Иван', 'ivan@mail.ru')");

  // 4. Дубликат уникального ключа
  err = await expectError('dup', () =>
    pool.query("INSERT INTO err_demo (id, name, email) VALUES (1, 'Копия', 'x@mail.ru')"));
  if (err) console.log(`[${err.code}] Дублирование ключа: id=1`);

  // 5. NULL в NOT NULL
  err = await expectError('null', () =>
    pool.query('INSERT INTO err_demo (name, email) VALUES (?, ?)', [null, 'n@mail.ru']));
  if (err) console.log(`[${err.code}] NULL в NOT NULL столбце: name`);

  // 6. Внешний ключ (в MySQL 8 код: ER_NO_REFERENCED_ROW_2)
  err = await expectError('fk', () =>
    pool.query('INSERT INTO err_child (parent_id) VALUES (?)', [999]));
  if (err) console.log(`[${err.code}] Нарушение внешнего ключа: parent_id=999`);
}

// ---- Обработка ошибок пула ----
function createManagedPool() {
  const p = mysql.createPool({ ...config, connectionLimit: 10 });
  p.pool.on('error', async (e) => {
    console.log(`[POOL ERROR] ${e.code}`);
    if (['PROTOCOL_CONNECTION_LOST', 'ECONNREFUSED', 'ETIMEDOUT'].includes(e.code)) {
      console.log('[POOL] Пересоздание пула...');
      try { await p.end(); } catch { /* пул уже сломан */ }
      managedPool = createManagedPool();
      console.log('[POOL] Пул пересоздан');
    }
  });
  return p;
}
let managedPool;

async function poolErrorsDemo() {
  console.log('\n=== Обработка ошибок пула ===');
  managedPool = createManagedPool();
  // Имитируем потерю соединения (при реальном обрыве событие генерируется так же)
  managedPool.pool.emit('error', Object.assign(new Error('Connection lost'), { code: 'PROTOCOL_CONNECTION_LOST' }));
  await new Promise((r) => setTimeout(r, 300));
  const [[r]] = await managedPool.query('SELECT 1 AS ok');
  console.log(`✔ Новый пул работает (SELECT 1 -> ${r.ok})`);
  await managedPool.end();
}

// ---- Потоковые запросы ----
async function fillBigData() {
  await pool.query('DROP TABLE IF EXISTS big_data');
  await pool.query(`CREATE TABLE big_data (
      id INT PRIMARY KEY AUTO_INCREMENT,
      payload VARCHAR(200) NOT NULL,
      value DOUBLE NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  const total = 100000, batch = 5000;
  for (let i = 0; i < total; i += batch) {
    const rows = Array.from({ length: batch }, (_, k) =>
      ['запись-' + (i + k) + '-' + 'x'.repeat(100), Math.random()]);
    await pool.query('INSERT INTO big_data (payload, value) VALUES ?', [rows]);
  }
}

function trackPeak() {
  let peak = 0;
  const timer = setInterval(() => { peak = Math.max(peak, process.memoryUsage().heapUsed); }, 20);
  return () => { clearInterval(timer); return Math.max(peak, process.memoryUsage().heapUsed); };
}

async function streamDemo() {
  console.log('\n=== Потоковый запрос ===');
  await fillBigData();
  const total = 100000;
  console.log(`Чтение ${total} записей...`);

  global.gc && global.gc();
  const stopTracking = trackPeak();
  const t0 = Date.now();
  let received = 0;
  let nextMark = 0.1;

  await new Promise((resolve, reject) => {
    // .stream() есть у callback-API, поэтому берём pool.pool
    const stream = pool.pool.query('SELECT * FROM big_data').stream();
    stream.on('data', () => {
      received++;
      if (received / total >= nextMark) {
        console.log(`[STREAM] Получено: ${received} (${Math.round((received / total) * 100)}%)`);
        nextMark = nextMark < 0.5 ? 0.5 : nextMark < 1 ? 1 : 2;
      }
    });
    stream.on('end', resolve);
    stream.on('error', reject);
  });
  console.log(`✔ Обработано за ${((Date.now() - t0) / 1000).toFixed(1)} сек`);
  console.log(`Пик памяти: ${mb(stopTracking())} МБ`);

  console.log('\nСравнение: SELECT целиком');
  global.gc && global.gc();
  const stop2 = trackPeak();
  try {
    const t1 = Date.now();
    const [rows] = await pool.query('SELECT * FROM big_data');
    console.log(`✔ Загружено ${rows.length} строк за ${((Date.now() - t1) / 1000).toFixed(1)} сек`);
  } catch (e) {
    console.log(`✖ Ошибка: ${e.message}`);
  }
  console.log(`Пик памяти: ${mb(stop2())} МБ`);
  console.log('(запустите с `node --expose-gc` для более честного замера)');
}

// ---- Транзакции ----
async function transactionDemo() {
  console.log('\n=== Транзакция ===');
  await pool.query('TRUNCATE TABLE err_child');
  await pool.query('DELETE FROM err_demo');
  await pool.query('ALTER TABLE err_demo AUTO_INCREMENT = 1');

  // 1) Успешная транзакция
  let conn = await pool.getConnection();
  try {
    console.log('Начало транзакции');
    await conn.beginTransaction();
    await conn.query("INSERT INTO err_demo (name, email) VALUES ('A', 'a@mail.ru')");
    console.log('✔ INSERT 1 выполнен');
    await conn.query("INSERT INTO err_demo (name, email) VALUES ('B', 'b@mail.ru')");
    console.log('✔ INSERT 2 выполнен');
    await conn.commit();
    console.log('✔ Commit выполнен');
  } catch (e) {
    await conn.rollback();
    console.log('Rollback выполнен');
  } finally {
    conn.release();
    console.log('Соединение возвращено в пул');
  }

  // 2) Откат: третий INSERT - дубликат
  console.log('\nНачало транзакции');
  conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query("INSERT INTO err_demo (name, email) VALUES ('C', 'c@mail.ru')");
    console.log('✔ INSERT 1 выполнен');
    await conn.query("INSERT INTO err_demo (name, email) VALUES ('D', 'd@mail.ru')");
    console.log('✔ INSERT 2 выполнен');
    await conn.query("INSERT INTO err_demo (name, email) VALUES ('E', 'a@mail.ru')");
    console.log('✔ INSERT 3 выполнен');
    await conn.commit();
  } catch (e) {
    console.log(`✖ INSERT 3 не выполнен (${e.code === 'ER_DUP_ENTRY' ? 'дубликат' : e.code})`);
    await conn.rollback();
    console.log('Rollback выполнен');
  } finally {
    conn.release();
    console.log('Соединение возвращено в пул');
  }
  const [[{ cnt }]] = await pool.query('SELECT COUNT(*) AS cnt FROM err_demo');
  console.log(`Записей в err_demo после отката: ${cnt} (C и D не сохранились)`);
}

(async () => {
  try {
    await errorsDemo();
    await poolErrorsDemo();
    await streamDemo();
    await transactionDemo();
  } catch (err) {
    console.error(`✖ [${err.code}] ${err.message}`);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
