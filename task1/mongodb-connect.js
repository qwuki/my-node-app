// ЛР23, задание 1: подключение к MongoDB, информация о сервере, heartbeat.
// Запуск: node task1/mongodb-connect.js [--bad-uri]
const { MongoClient } = require('mongodb');
const config = require('../config');

const BAD_URI = process.argv.includes('--bad-uri');
const BAD_URI_VALUE = 'mongodb://student:wrong@localhost:27099/bbmo_01_23?serverSelectionTimeoutMS=2000';

const maskUri = (uri) => uri.replace(/\/\/([^:@/]+):([^@/]+)@/, '//$1:****@');

async function heartbeatDemo(client, seconds = 3) {
  console.log('\n=== Heartbeat ===');
  let ok = 0;
  let failed = 0;
  const onOk = (e) => {
    ok++;
    if (ok <= 3) console.log(`[HEARTBEAT] Успешно: ${new Date().toISOString()} (${e.duration} ms)`);
  };
  const onFail = (e) => {
    failed++;
    if (failed <= 3) console.log(`[HEARTBEAT] Неудачно: ${e.failure?.message || 'нет связи'}`);
  };
  client.on('serverHeartbeatSucceeded', onOk);
  client.on('serverHeartbeatFailed', onFail);

  await new Promise((r) => setTimeout(r, seconds * 1000));
  client.off('serverHeartbeatSucceeded', onOk);
  client.off('serverHeartbeatFailed', onFail);
  console.log(ok || failed
    ? `✔ Соединение ${failed === 0 ? 'стабильно' : 'нестабильно'}: успешно ${ok}, ошибок ${failed}`
    : '(за 3 секунды heartbeat не пришёл)');
  console.log('Драйвер переподключается автоматически при потере связи (топология отслеживается в фоне)');
}

async function main() {
  const uri = BAD_URI ? BAD_URI_VALUE : config.mongoUri;
  console.log('=== Подключение к MongoDB ===');
  console.log(`URI: ${maskUri(uri)}`);

  // heartbeatFrequencyMS уменьшен, чтобы события было видно за короткую демонстрацию
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 2500, heartbeatFrequencyMS: 500 });

  try {
    // 1. client.connect() - установка соединения с кластером
    await client.connect();
    console.log('✔ Подключение установлено');

    // 2. client.db(dbName) - лёгкий доступ к базе (создаётся лениво)
    const db = client.db(config.dbName);
    const admin = client.db('admin');

    // 3. db.command({ ping: 1 }) - проверка связи
    await db.command({ ping: 1 });
    console.log('✔ ping: 1');

    // 4. Информация о сервере
    console.log('\n=== Информация о сервере ===');
    const build = await admin.command({ buildInfo: 1 });
    console.log(`Версия MongoDB: ${build.version}`);
    console.log(`База данных: ${config.dbName}`);
    const user = (() => { try { return new URL(uri).username || 'anonymous'; } catch { return 'anonymous'; } })();
    console.log(`Пользователь: ${user}`);

    const { databases } = await admin.command({ listDatabases: 1 });
    console.log('Список БД:');
    databases.forEach((d) => console.log(`- ${d.name}`));

    const collections = await db.listCollections().toArray();
    console.log(`\nКоллекции в ${config.dbName}:`);
    if (collections.length === 0) console.log('(пусто — БД создаётся лениво при первой вставке)');
    else collections.forEach((c) => console.log(`- ${c.name}`));

    // 5. Heartbeat / переподключение
    await heartbeatDemo(client);
  } catch (err) {
    console.log(`✖ [${err.codeName || err.name}] ${err.message.split('\n')[0]}`);
    console.log('Подсказка: проверьте URI, что mongod запущен и доступен порт 27017');
    process.exitCode = 1;
  } finally {
    // client.close() - закрытие соединения
    await client.close();
    console.log('\n✖ Соединение закрыто');
  }
}

main();
