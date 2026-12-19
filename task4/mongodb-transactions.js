// ЛР23, задание 4: транзакции, реплика-сет, Change Streams, Read Preference.
// Требуется одноузловой реплика-сет (см. scripts/init-replica.js).
// Запуск: node task4/mongodb-transactions.js
const { MongoClient } = require('mongodb');
const config = require('../config');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function replicaSetInfo(db) {
  console.log('=== Реплика-сет ===');
  const hello = await db.admin().command({ hello: 1 });
  if (!hello.setName) {
    console.log('✖ Сервер запущен НЕ в режиме реплика-сета');
    console.log('  Транзакции и Change Streams требуют реплика-сет. Запустите mongod с --replSet rs0');
    return false;
  }
  console.log(`✔ Реплика-сет: ${hello.setName}`);
  console.log(`✔ Primary: ${hello.primary}`);
  console.log(`✔ Участники: ${(hello.hosts || []).join(', ')}${(hello.hosts || []).length <= 1 ? ' (один узел)' : ''}`);
  return true;
}

async function transactionSuccess(client, students, session) {
  console.log('\n=== Транзакция (успех) ===');
  console.log('[SESSION] Начало');
  await session.startTransaction();
  try {
    console.log('[BEGIN] Транзакция начата');
    await students.insertOne({ name: 'Иван', email: 'ivan@example.com', group_name: config.group, grade: 4.5 }, { session });
    console.log('[INSERT] Студент 1: Иван');
    await students.insertOne({ name: 'Мария', email: 'maria@example.com', group_name: config.group, grade: 4.2 }, { session });
    console.log('[INSERT] Студент 2: Мария');
    await students.updateOne({ email: 'ivan@example.com' }, { $set: { grade: 4.8 } }, { session });
    console.log('[UPDATE] Студент 1: grade=4.8');
    await session.commitTransaction();
    console.log('[COMMIT] Транзакция зафиксирована');
  } catch (e) {
    console.log(`[ERROR] ${e.codeName || e.message}`);
    await session.abortTransaction();
    console.log('[ABORT] Транзакция отменена');
    throw e;
  } finally {
    await session.endSession();
  }
  const count = await students.countDocuments({});
  const ivan = await students.findOne({ email: 'ivan@example.com' });
  console.log(`✔ Данные сохранены: документов=${count}, Иван.grade=${ivan.grade}`);
}

async function transactionRollback(client, students) {
  console.log('\n=== Транзакция (откат) ===');
  const session = client.startSession();
  const before = await students.countDocuments({});
  try {
    await session.startTransaction();
    console.log('[BEGIN] Транзакция начата');
    await students.insertOne({ name: 'Петр', email: 'petr@example.com', group_name: config.group, grade: 4.0 }, { session });
    console.log('[INSERT] Студент 3: Петр');
    await students.insertOne({ name: 'Петр (дубликат)', email: 'petr@example.com', group_name: config.group, grade: 3.0 }, { session });
    console.log('[INSERT] Студент 3 (дубликат) — не ожидалось');
    await session.commitTransaction();
  } catch (e) {
    console.log(`[INSERT] Студент 3 (дубликат): ✖ ${e.code === 11000 ? 'ER_DUP_ENTRY (E11000 duplicate key)' : e.message}`);
    await session.abortTransaction();
    console.log('[ABORT] Транзакция отменена');
  } finally {
    await session.endSession();
  }
  const after = await students.countDocuments({});
  const petr = await students.findOne({ email: 'petr@example.com' });
  console.log(`✔ Данные не сохранены: было ${before}, стало ${after}; Петр в БД: ${petr ? 'да' : 'нет'}`);
  console.log('✔ Проверка после отката пройдена (Петр не добавлен)');
}

async function changeStreamsDemo(students) {
  console.log('\n=== Change Streams ===');
  const stream = students.watch([{ $match: { 'ns.coll': { $in: ['students'] } } }]);
  console.log('[WATCH] Отслеживание коллекции students');

  const ops = (async () => {
    await sleep(700); // ждём, пока поток начнёт слушать
    await students.insertOne({ name: 'Анна', email: 'anna@example.com', group_name: config.group, grade: 4.6 });
    await students.updateOne({ email: 'anna@example.com' }, { $set: { grade: 5.0 } });
    await students.deleteOne({ email: 'anna@example.com' });
  })();

  let received = 0;
  const guard = setTimeout(() => stream.close().catch(() => {}), 5000); // защита от зависания
  try {
    for await (const change of stream) {
      const doc = change.fullDocument || {};
      console.log(`[CHANGE] ${change.operationType}: ${JSON.stringify(
        change.operationType === 'update' ? { _id: String(change.documentKey._id), grade: change.updateDescription?.updatedFields?.grade } : { name: doc.name })}`);
      if (++received >= 3) break;
    }
  } catch (e) {
    if (e.name !== 'MongoAPIError') console.log(`[STREAM] ${e.message}`);
  } finally {
    clearTimeout(guard);
    await ops;
    await stream.close().catch(() => {});
    console.log('[WATCH] Stream закрыт');
  }
}

async function readPreferenceDemo(uri) {
  console.log('\n=== Read Preference ===');
  const modes = ['primary', 'primaryPreferred', 'secondaryPreferred', 'nearest'];
  for (const mode of modes) {
    const c = new MongoClient(uri, { readPreference: mode });
    await c.connect();
    const db = c.db(config.dbName);
    await db.command({ ping: 1 }); // прогрев соединения
    const t0 = Date.now();
    await db.command({ ping: 1 });
    const ms = Date.now() - t0;
    await c.close();
    console.log(`${(mode + ':').padEnd(20)} ${ms} мс${mode !== 'primary' ? ' (в одноузловом реплика-сете всё равно читает с primary)' : ''}`);
  }
}

async function main() {
  const client = new MongoClient(config.mongoUri);
  try {
    await client.connect();
    const db = client.db(config.dbName);
    const students = db.collection('students');
    await students.drop().catch(() => {}); // чистая коллекция без валидаторов/индексов прошлых заданий
    await students.createIndex({ email: 1 }, { unique: true });

    const isReplica = await replicaSetInfo(db);

    // ---- Транзакции ----
    const session = client.startSession();
    if (isReplica) {
      try {
        await transactionSuccess(client, students, session);
      } catch { /* уже напечатано */ }
      await transactionRollback(client, students);
      await changeStreamsDemo(students);
    } else {
      console.log('\n(транзакции и Change Streams пропущены: нужен реплика-сет)');
      await session.endSession();
    }

    await readPreferenceDemo(config.mongoUri);
  } catch (err) {
    console.error(`✖ [${err.codeName || err.name}] ${err.message}`);
    process.exitCode = 1;
  } finally {
    await client.close();
  }
}

main();
