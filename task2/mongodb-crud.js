// ЛР23, задание 2: CRUD-операции в MongoDB (коллекция students).
// Запуск: node task2/mongodb-crud.js
const { MongoClient } = require('mongodb');
const config = require('../config');

const GROUP = config.group;
const short = (doc) => JSON.stringify(doc, (k, v) => (k === '_id' ? String(v) : v));

async function main() {
  const client = new MongoClient(config.mongoUri);
  try {
    await client.connect();
    const db = client.db(config.dbName);
    const students = db.collection('students');

    console.log(`=== Коллекция students (группа ${GROUP}) ===\n`);
    await students.deleteMany({});
    await students.dropIndexes().catch(() => {}); // убираем индексы прошлых заданий (email unique и т.д.)

    // ---------- INSERT ----------
    console.log('--- INSERT ---');
    const one = await students.insertOne({
      name: 'Иван', group_name: GROUP, course: 2, grade: 4.5, created_at: new Date(),
    });
    console.log(`✔ Вставлен: insertedId=${one.insertedId}`);

    const many = await students.insertMany([
      { name: 'Мария', group_name: GROUP, course: 2, grade: 3.8, created_at: new Date() },
      { name: 'Петр', group_name: GROUP, course: 2, grade: 4.2, created_at: new Date() },
      { name: 'Анна', group_name: 'ББМО-02-23', course: 1, grade: 4.9, created_at: new Date() },
      { name: 'Олег', group_name: 'ББМО-02-23', course: 1, grade: 2.7, created_at: new Date() },
    ]);
    console.log(`✔ Вставлено ${Object.keys(many.insertedIds).length} документа: insertedIds={${Object.values(many.insertedIds).join(', ')}}`);

    // индекс по group_name
    await students.createIndex({ group_name: 1 });
    console.log('✔ Создан индекс: group_name_1');

    // ---------- SELECT ----------
    console.log('\n--- SELECT ---');
    const all = await students.find({}).toArray();
    console.log(`Все документы (${all.length}):`);
    all.forEach((s) => console.log(`  ${short(s)}`));

    const filtered = await students.find({ group_name: GROUP }).toArray();
    console.log(`\nС фильтром по группе (${filtered.length}):`);
    filtered.forEach((s) => console.log(`  ${short({ name: s.name, group: s.group_name, grade: s.grade })}`));

    const sorted = await students.find({}).sort({ grade: -1 }).limit(3).toArray();
    console.log('\nС сортировкой по grade (-1) и limit(3):');
    sorted.forEach((s) => console.log(`  name=${s.name}, grade=${s.grade}`));

    const page = await students.find({}).sort({ _id: 1 }).limit(2).skip(2).toArray();
    console.log('\nПагинация limit(2).skip(2):');
    page.forEach((s) => console.log(`  name=${s.name}`));

    const byId = await students.findOne({ _id: one.insertedId });
    console.log(`\nfindOne({ _id: insertedId }): name=${byId.name}`);

    // ---------- UPDATE ----------
    console.log('\n--- UPDATE ---');
    const u1 = await students.updateOne({ name: 'Иван' }, { $set: { grade: 5.0 }, $push: { tags: 'отличник' } });
    console.log(`✔ updateOne ($set, $push): matchedCount=${u1.matchedCount}, modifiedCount=${u1.modifiedCount}`);
    const u2 = await students.updateMany({ group_name: GROUP }, { $inc: { course: 1 } });
    console.log(`✔ updateMany (group=${GROUP}, $inc course+1): matchedCount=${u2.matchedCount}, modifiedCount=${u2.modifiedCount}`);
    const u3 = await students.updateOne({ name: 'Иван' }, { $unset: { tags: '' } });
    console.log(`✔ updateOne ($unset tags): modifiedCount=${u3.modifiedCount}`);

    // ---------- DELETE ----------
    console.log('\n--- DELETE ---');
    const d1 = await students.deleteOne({ name: 'Анна' });
    console.log(`✔ deleteOne: deletedCount=${d1.deletedCount}`);
    const d2 = await students.deleteMany({ grade: { $lt: 3 } });
    console.log(`✔ deleteMany (grade < 3): deletedCount=${d2.deletedCount}`);

    // ---------- ПРОЕКЦИИ ----------
    console.log('\n--- ПРОЕКЦИИ ---');
    const full = await students.find({}).toArray();
    const projected = await students.find({}, { projection: { name: 1, grade: 1, _id: 0 } }).toArray();
    const fullBytes = Buffer.byteLength(JSON.stringify(full));
    const projBytes = Buffer.byteLength(JSON.stringify(projected));
    console.log(`Полная выборка (${fullBytes} байт):`);
    full.slice(0, 2).forEach((s) => console.log(`  ${short(s)}`));
    console.log(`Проекция name+grade (${projBytes} байт, экономия ${Math.round((1 - projBytes / fullBytes) * 100)}%):`);
    projected.slice(0, 2).forEach((s) => console.log(`  ${short(s)}`));
  } catch (err) {
    console.error(`✖ [${err.codeName || err.name}] ${err.message}`);
    process.exitCode = 1;
  } finally {
    await client.close();
  }
}

main();
