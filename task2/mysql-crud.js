const mysql = require('mysql2/promise');
const config = require('../config');

const GROUP = 'ББМО-01-23';
const pool = mysql.createPool({ ...config, connectionLimit: 10 });

const fmt = (s) => `id=${s.id}, name=${s.name}, group=${s.group_name}, grade=${s.grade === null ? 'NULL' : Number(s.grade).toFixed(2)}`;

async function createTable() {
  console.log('=== Создание таблицы ===');
  await pool.query('DROP TABLE IF EXISTS students');
  await pool.query(`
    CREATE TABLE students (
      id INT PRIMARY KEY AUTO_INCREMENT,
      name VARCHAR(100) NOT NULL,
      group_name VARCHAR(20) NOT NULL,
      course INT NOT NULL,
      grade DECIMAL(3,2),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  console.log('✔ Таблица students создана');
}

async function insertDemo() {
  console.log('\n=== INSERT ===');
  const [one] = await pool.query(
    'INSERT INTO students (name, group_name, course, grade) VALUES (?, ?, ?, ?)',
    ['Иван', GROUP, 2, 4.5]
  );
  console.log(`✔ Вставлен студент: id=${one.insertId}, affectedRows=${one.affectedRows}`);
  // Для массовой вставки в mysql2 используется query + вложенный массив (VALUES ?)
  const [many] = await pool.query(
    'INSERT INTO students (name, group_name, course, grade) VALUES ?',
    [[['Мария', GROUP, 2, 3.8], ['Петр', GROUP, 2, 4.2], ['Анна', 'ББМО-02-23', 1, 4.9]]]
  );
  console.log(`✔ Вставлено ${many.affectedRows} студента: affectedRows=${many.affectedRows}`);
}

async function selectDemo() {
  console.log('\n=== SELECT ===');
  let [rows] = await pool.query('SELECT * FROM students');
  console.log('Все студенты:');
  rows.forEach((r) => console.log(fmt(r)));

  [rows] = await pool.query(
    'SELECT * FROM students WHERE group_name = ? ORDER BY grade DESC', [GROUP]);
  console.log(`\nСтуденты группы ${GROUP} (сортировка по grade):`);
  rows.forEach((r) => console.log(`id=${r.id}, name=${r.name}, grade=${Number(r.grade).toFixed(2)}`));

  const limit = 2;
  for (const page of [0, 1]) {
    [rows] = await pool.query(
      'SELECT * FROM students ORDER BY id LIMIT ? OFFSET ?', [limit, page * limit]);
    console.log(`\nПагинация (LIMIT ${limit} OFFSET ${page * limit}):`);
    rows.forEach((r) => console.log(fmt(r)));
  }
}

async function updateDemo() {
  console.log('\n=== UPDATE ===');
  let [r] = await pool.query('UPDATE students SET grade = ? WHERE id = ?', [4.7, 1]);
  console.log(`✔ Обновлён студент id=1: affectedRows=${r.affectedRows}, changedRows=${r.changedRows}`);
  [r] = await pool.query('UPDATE students SET grade = ? WHERE id = ?', [4.7, 1]);
  console.log(`✔ Повторное обновление: affectedRows=${r.affectedRows}, changedRows=${r.changedRows}`);
}

async function deleteDemo() {
  console.log('\n=== DELETE ===');
  let [r] = await pool.query('DELETE FROM students WHERE id = ?', [1]);
  console.log(`✔ Удалён студент id=1: affectedRows=${r.affectedRows}`);
  // Удаление всей группы - ВСЕГДА с WHERE!
  [r] = await pool.query('DELETE FROM students WHERE group_name = ?', ['ББМО-02-23']);
  console.log(`✔ Удалена группа ББМО-02-23: affectedRows=${r.affectedRows}`);
}

async function injectionDemo() {
  console.log('\n=== Защита от SQL-инъекции ===');
  const evil = "'; DROP TABLE students; --";
  console.log(`Попытка инъекции: "${evil}"`);

  // Небезопасно: конкатенация. Сам запрос НЕ выполняем с DROP -
  // по умолчанию multipleStatements=false, поэтому показываем итоговую строку.
  const unsafe = "SELECT * FROM students WHERE name = '" + evil + "'";
  console.log(`✖ Конкатенация даёт SQL: ${unsafe}`);
  console.log('  (в системе с multipleStatements=true таблица была бы удалена)');

  // Классическая инъекция, которая реально срабатывает без multipleStatements:
  const bypass = "' OR '1'='1";
  const [leaked] = await pool.query("SELECT * FROM students WHERE name = '" + bypass + "'");
  console.log(`✖ Конкатенация + "' OR '1'='1" вернула ${leaked.length} строк(и) вместо 0`);

  // Безопасно: плейсхолдеры
  const [safe] = await pool.query('SELECT * FROM students WHERE name = ?', [evil]);
  console.log(`✔ Параметризованный запрос безопасен (найдено строк: ${safe.length})`);
  const [[{ cnt }]] = await pool.query('SELECT COUNT(*) AS cnt FROM students');
  console.log(`✔ Таблица students на месте, записей: ${cnt}`);
}

(async () => {
  try {
    await createTable();
    await insertDemo();
    await selectDemo();
    await updateDemo();
    await deleteDemo();
    await injectionDemo();
  } catch (err) {
    console.error(`✖ [${err.code}] ${err.message}`);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
