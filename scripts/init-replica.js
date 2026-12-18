// Инициализация одноузлового реплика-сета rs0 (нужен для транзакций и Change Streams).
// Запуск: node scripts/init-replica.js
const { MongoClient } = require('mongodb');
const config = require('../config');

(async () => {
  const client = new MongoClient(config.mongoUri);
  try {
    await client.connect();
    const admin = client.db('admin');
    try {
      const r = await admin.command({
        replSetInitiate: { _id: 'rs0', members: [{ _id: 0, host: 'localhost:27017' }] },
      });
      console.log('✔ Реплика-сет инициализирован:', r.ok === 1 ? 'rs0' : r);
    } catch (e) {
      if (e.code === 23 || /already initialized/i.test(e.message)) {
        console.log('✔ Реплика-сет уже инициализирован');
      } else {
        throw e;
      }
    }
    const hello = await admin.command({ hello: 1 });
    console.log(`setName=${hello.setName || 'нет'} primary=${hello.primary || '-'} isWritablePrimary=${hello.isWritablePrimary}`);
  } finally {
    await client.close();
  }
})().catch((e) => { console.error('✖', e.message); process.exit(1); });
