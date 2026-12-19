// ЛР23, задание 3: курсоры, агрегации, потоковая обработка, индексы, текстовый поиск.
// Запуск: node task3/mongodb-advanced.js   (SEED_COUNT=... можно переопределить объём)
const { MongoClient } = require('mongodb');
const { spawnSync } = require('child_process');
const config = require('../config');

const GROUP = config.group;
const SEED_COUNT = Number(process.env.SEED_COUNT) || 1_000_000;
const mb = (b) => (b / 1024 / 1024).toFixed(0);

async function measure(fn) {
  if (global.gc) global.gc();
  let peak = process.memoryUsage().heapUsed;
  const timer = setInterval(() => { peak = Math.max(peak, process.memoryUsage().heapUsed); }, 20);
  const t0 = Date.now();
  const result = await fn();
  clearInterval(timer);
  peak = Math.max(peak, process.memoryUsage().heapUsed);
  return { ms: Date.now() - t0, peak, result };
}

async function seed(students) {
  console.log(`Генерация ${SEED_COUNT} документов...`);
  await students.deleteMany({});
  const names = ['Иван Иванов', 'Мария Петрова', 'Петр Сидоров', 'Анна Кузнецова', 'Олег Смирнов', 'Елена Попова', 'Дмитрий Волков', 'Ольга Морозова'];
  const groups = ['ББМО-01-23', 'ББМО-02-23', 'ББМО-03-23'];
  const t0 = Date.now();
  const batchSize = 10000;
  for (let i = 0; i < SEED_COUNT; i += batchSize) {
    const docs = Array.from({ length: Math.min(batchSize, SEED_COUNT - i) }, (_, k) => {
      const n = i + k;
      return {
        name: names[n % names.length],
        group_name: groups[n % groups.length],
        course: (n % 4) + 1,
        grade: Number((2.5 + (n % 250) / 100).toFixed(2)),
        email: `student${n}@example.com`,
        created_at: new Date(),
      };
    });
    await students.insertMany(docs, { ordered: false });
  }
  console.log(`✔ Сгенерировано за ${((Date.now() - t0) / 1000).toFixed(1)} сек`);
}

async function cursorDemo(students) {
  console.log('\n=== Курсоры ===');
  const c1 = students.find({}).batchSize(1000);
  const it = await measure(async () => {
    let n = 0;
    for await (const doc of c1) n++; // итерация без загрузки всего в память
    return n;
  });
  console.log(`Итерация через for await (batchSize=1000):`);
  console.log(`  Получено ${it.result} документов за ${(it.ms / 1000).toFixed(2)} сек`);
  console.log(`  Пик памяти: ${mb(it.peak)} МБ`);

  const c2 = students.find({}).batchSize(500);
  const first = await c2.next();
  const second = await c2.next();
  console.log(`\ncursor.next() по одному: ${first.name}, ${second.name}`);
  await c2.close(); // закрытие курсора
  console.log('✔ Курсор закрыт через cursor.close()');
}

async function memoryDemo(students) {
  console.log('\n=== Сравнение памяти: toArray() vs итерация ===');
  const arr = await measure(async () => {
    const all = await students.find({}).toArray(); // всё в память - опасно
    return all.length;
  });
  console.log(`toArray(): загружено ${arr.result} документов за ${(arr.ms / 1000).toFixed(2)} сек, пик ${mb(arr.peak)} МБ`);

  const iter = await measure(async () => {
    let n = 0;
    for await (const doc of students.find({}).batchSize(1000)) n++;
    return n;
  });
  console.log(`for await:  обработано ${iter.result} документов за ${(iter.ms / 1000).toFixed(2)} сек, пик ${mb(iter.peak)} МБ`);
  console.log(`✔ Итерация экономит ${mb(Math.max(0, arr.peak - iter.peak))} МБ (документов одинаково: ${arr.result === iter.result})`);

  // Честная демонстрация OOM: дочерний процесс с ограниченным heap (96 МБ)
  const child = (mode) => {
    const r = spawnSync(process.execPath, ['--max-old-space-size=96', __filename, '--mem-child', mode], { encoding: 'utf8' });
    const out = (r.stderr || '') + (r.stdout || '');
    const oom = /heap out of memory|Reached heap limit/i.test(out);
    const last = out.trim().split('\n').filter(Boolean).pop() || '';
    return { ok: r.status === 0, oom, tail: oom ? 'JavaScript heap out of memory' : last };
  };
  const arrChild = child('toArray');
  const iterChild = child('iterate');
  console.log('\nДочерний процесс с ограничением heap 96 МБ:');
  console.log(`  toArray(): ${arrChild.ok ? 'успех' : `✖ ${arrChild.tail}`}`);
  console.log(`  for await: ${iterChild.ok ? `✔ ${iterChild.tail}` : `✖ ${iterChild.tail}`}`);
}

async function aggregationDemo(db, students) {
  console.log('\n=== Агрегации ===');
  const byGroup = await students.aggregate([
    { $match: { grade: { $ne: null } } },
    { $group: { _id: '$group_name', avgGrade: { $avg: '$grade' }, students: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]).toArray();
  console.log('Средний балл по группам:');
  byGroup.forEach((g) => console.log(`  ${g._id}: ${g.avgGrade.toFixed(2)} (${g.students} студентов)`));

  const byCourse = await students.aggregate([
    { $group: { _id: '$course', count: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]).toArray();
  console.log('\nКоличество по курсам:');
  byCourse.forEach((c) => console.log(`  ${c._id} курс: ${c.count}`));

  const top = await students.aggregate([
    { $sort: { grade: -1 } }, { $limit: 10 },
    { $project: { _id: 0, name: 1, grade: 1 } },
  ]).toArray();
  console.log('\nТоп-10 по оценке:');
  top.forEach((s, i) => console.log(`  ${i + 1}. ${s.name} - ${s.grade}`));

  const lookup = await students.aggregate([
    { $group: { _id: '$group_name', students: { $sum: 1 } } },
    { $lookup: { from: 'groups', localField: '_id', foreignField: 'name', as: 'group' } },
    { $unwind: '$group' },
    { $project: { _id: 0, group_name: '$_id', students: 1, curator: '$group.curator' } },
    { $sort: { group_name: 1 } },
  ]).toArray();
  console.log('\n$lookup (JOIN с groups):');
  lookup.forEach((g) => console.log(`  ${JSON.stringify(g)}`));
}

async function indexDemo(students) {
  console.log('\n=== Индексы ===');
  await students.dropIndexes().catch(() => {});
  const filter = { group_name: GROUP, grade: { $gte: 4 } };
  const sort = { grade: -1 };

  const before = await students.find(filter).sort(sort).limit(50).explain('executionStats');
  console.log('explain() без индекса:');
  console.log(`  executionTimeMillis: ${before.executionStats.executionTimeMillis}`);
  console.log(`  totalDocsExamined: ${before.executionStats.totalDocsExamined}`);

  console.log(`✔ Создан индекс: ${await students.createIndex({ group_name: 1 })}`);
  console.log(`✔ Создан составной индекс: ${await students.createIndex({ group_name: 1, grade: -1 })}`);
  console.log(`✔ Создан уникальный индекс: ${await students.createIndex({ email: 1 }, { unique: true })}`);

  const after = await students.find(filter).sort(sort).limit(50).explain('executionStats');
  console.log('explain() с индексом group_name_1_grade_-1:');
  console.log(`  executionTimeMillis: ${after.executionStats.executionTimeMillis}`);
  console.log(`  totalDocsExamined: ${after.executionStats.totalDocsExamined}`);
  console.log(`  totalKeysExamined: ${after.executionStats.totalKeysExamined}`);
  const speedup = before.executionStats.totalDocsExamined / Math.max(1, after.executionStats.totalDocsExamined);
  console.log(`✔ Просмотрено документов меньше в ${speedup.toFixed(0)} раз`);
}

async function textSearchDemo(students) {
  console.log('\n=== Текстовый поиск ===');
  console.log(`✔ Создан текстовый индекс: ${await students.createIndex({ name: 'text' })}`);
  const found = await students.find({ $text: { $search: 'Иван' } }, { projection: { score: { $meta: 'textScore' }, name: 1 } })
    .sort({ score: { $meta: 'textScore' } }).limit(5).toArray();
  console.log(`find({ $text: { $search: "Иван" } }) — показаны 5 из найденных:`);
  found.forEach((s) => console.log(`  score=${Number(s.score).toFixed(2)}, name="${s.name}"`));
}

async function main() {
  const client = new MongoClient(config.mongoUri);
  try {
    await client.connect();
    const db = client.db(config.dbName);
    const students = db.collection('students');
    const groups = db.collection('groups');
    await groups.deleteMany({});
    await groups.insertMany([
      { name: 'ББМО-01-23', curator: 'Иванов И.И.' },
      { name: 'ББМО-02-23', curator: 'Петрова П.П.' },
      { name: 'ББМО-03-23', curator: 'Сидоров С.С.' },
    ]);

    await seed(students);
    await cursorDemo(students);
    await memoryDemo(students);
    await aggregationDemo(db, students);
    await indexDemo(students);
    await textSearchDemo(students);
  } catch (err) {
    console.error(`✖ [${err.codeName || err.name}] ${err.message}`);
    process.exitCode = 1;
  } finally {
    await client.close();
  }
}

// Режим дочернего процесса для сравнения памяти (heap ограничен снаружи).
if (process.argv.includes('--mem-child')) {
  (async () => {
    const client = new MongoClient(config.mongoUri);
    try {
      await client.connect();
      const students = client.db(config.dbName).collection('students');
      if (process.argv.includes('toArray')) {
        const all = await students.find({}).toArray();
        console.log(`OK toArray: ${all.length}`);
      } else {
        let n = 0;
        for await (const doc of students.find({}).batchSize(1000)) n++;
        console.log(`OK iterate: ${n}`);
      }
    } finally {
      await client.close();
    }
  })().catch((e) => { console.error(`FAIL ${e.message}`); process.exit(1); });
} else {
  main();
}
