const mysql = require('mysql2/promise');
const config = require('../config');
const { StudentDAO } = require('./StudentDAO');

const pool = mysql.createPool({ ...config, connectionLimit: 10 });
const dao = new StudentDAO(pool);

const line = (s) => `id=${s.id}, name=${s.name}, group=${s.group_name}, grade=${s.grade === null ? 'NULL' : Number(s.grade).toFixed(2)}`;
const plural = (n) => (n % 10 === 1 && n % 100 !== 11 ? 'студент' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'студента' : 'студентов');

async function prepare() {
  await pool.query('DROP TABLE IF EXISTS students');
  await pool.query(`CREATE TABLE students (
      id INT PRIMARY KEY AUTO_INCREMENT,
      name VARCHAR(100) NOT NULL,
      group_name VARCHAR(20) NOT NULL,
      course INT NOT NULL,
      grade DECIMAL(3,2),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
}

async function seed() {
  const names = ['Иван', 'Мария', 'Петр', 'Анна', 'Олег', 'Елена', 'Дмитрий', 'Ольга', 'Сергей', 'Наталья'];
  const surnames = ['Иванов', 'Петров', 'Сидоров', 'Кузнецов', 'Смирнов', 'Попов', 'Волков', 'Морозов', 'Лебедев', 'Козлов'];
  const groups = ['ББМО-01-23', 'ББМО-01-23', 'ББМО-02-23', 'ББМО-03-23'];
  const rows = [];
  for (let i = 0; i < 100; i++) {
    const grade = i % 17 === 0 ? null : Number((2.5 + Math.random() * 2.5).toFixed(2));
    rows.push([`${names[i % 10]} ${surnames[(i * 3) % 10]}`, groups[i % 4], (i % 4) + 1, grade]);
  }
  await pool.query('INSERT INTO students (name, group_name, course, grade) VALUES ?', [rows]);
}

async function tryCreate(data) {
  try {
    const s = await dao.create(data);
    console.log(`✔ Создан: id=${s.id}, name=${s.name}`);
  } catch (e) {
    console.log(`✖ Ошибка: ${e.message}`);
  }
}

(async () => {
  try {
    console.log('=== StudentDAO (группа ББМО-01-23) ===');
    await prepare();

    console.log('\n--- Создание с валидацией ---');
    await tryCreate({ name: 'Иван', group_name: 'ББМО-01-23', course: 2, grade: 4.5 });
    await tryCreate({ name: 'И', group_name: 'ББМО-01-23', course: 2 });
    await tryCreate({ name: 'Мария', group_name: 'ГРУППА-1', course: 2 });
    await tryCreate({ name: 'Петр', group_name: 'ББМО-01-23', course: 7 });
    await tryCreate({ name: 'Олег', group_name: 'ББМО-01-23', course: 2, grade: 6 });
    await seed();

    console.log('\n--- Пагинация ---');
    const page = await dao.findAll({ limit: 5, offset: 0 });
    console.log('findAll({ limit: 5, offset: 0 }):');
    console.log(`Всего: ${page.total}, Страница: ${page.page}/${page.pages}`);
    page.data.forEach((s) => console.log(line(s)));

    console.log('\n--- Фильтры ---');
    let r = await dao.findAll({ group_name: 'ББМО-01-23', course: 2, limit: 1000 });
    console.log("findAll({ group_name: 'ББМО-01-23', course: 2 }):");
    console.log(`Найдено: ${r.total} ${plural(r.total)}`);
    r = await dao.findAll({ grade_min: 4.0, grade_max: 5.0, limit: 1000 });
    console.log('findAll({ grade_min: 4.0, grade_max: 5.0 }):');
    console.log(`Найдено: ${r.total} ${plural(r.total)}`);

    console.log('\n--- Сортировка ---');
    r = await dao.findAll({ sort: 'grade_desc', limit: 3 });
    console.log("findAll({ sort: 'grade_desc', limit: 3 }):");
    r.data.forEach((s) => console.log(line(s)));
    r = await dao.findAll({ sort: 'name_asc', limit: 3 });
    console.log("findAll({ sort: 'name_asc', limit: 3 }):");
    r.data.forEach((s) => console.log(line(s)));

    console.log('\n--- Поиск ---');
    const found = await dao.search('Иван');
    console.log("search('Иван'):");
    console.log(`Найдено: ${found.length} ${plural(found.length)}`);
    found.slice(0, 5).forEach((s) => console.log(`id=${s.id}, name=${s.name}`));

    console.log('\n--- Update / Delete ---');
    const upd = await dao.update(1, { grade: 5 });
    console.log(`update(1, {grade: 5}) -> grade=${upd.grade}`);
    console.log(`delete(1) -> ${await dao.delete(1)}, повторно -> ${await dao.delete(1)}`);

    console.log('\n--- Статистика ---');
    const st = await dao.getStats();
    console.log(`Всего студентов: ${st.total}`);
    console.log(`Средний балл: ${st.averageGrade}`);
    console.log(`Минимальная оценка: ${st.minGrade.toFixed(2)}`);
    console.log(`Максимальная оценка: ${st.maxGrade.toFixed(2)}`);
    console.log('По группам:');
    Object.entries(st.byGroup).forEach(([g, n]) => console.log(`  ${g}: ${n}`));
    console.log('По курсам:');
    Object.entries(st.byCourse).forEach(([c, n]) => console.log(`  ${c} курс: ${n}`));
  } catch (e) {
    console.error(`✖ [${e.code}] ${e.message}`);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
