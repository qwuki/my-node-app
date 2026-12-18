// Генерация тестовых пользователей: node task5/scripts/seed.js
const bcrypt = require('bcryptjs');
const { connect, close } = require('../src/db');
const User = require('../src/models/user');

const NAMES = ['Иван Иванов', 'Мария Петрова', 'Петр Сидоров', 'Анна Кузнецова', 'Олег Смирнов', 'Елена Попова'];
const GROUPS = ['ББМО-01-23', 'ББМО-02-23', 'ББМО-03-23'];

(async () => {
  const db = await connect();
  try {
    await User.ensureIndexes(db);
    const password = await bcrypt.hash('student123', 10);
    const docs = Array.from({ length: 100 }, (_, i) => ({
      name: NAMES[i % NAMES.length],
      email: `user${i}@example.com`,
      group_name: GROUPS[i % GROUPS.length],
      age: 17 + (i % 20),
      course: (i % 4) + 1,
      password,
      role: 'user',
      created_at: new Date(),
    }));
    const r = await db.collection('users').insertMany(docs, { ordered: false });
    console.log(`✔ Вставлено пользователей: ${Object.keys(r.insertedIds).length}`);
  } finally {
    await close();
  }
})().catch((e) => { console.error('✖', e.message); process.exit(1); });
