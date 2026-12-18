// Миграция 002: администратор по умолчанию.
const bcrypt = require('bcryptjs');

module.exports = {
  async up(db) {
    await db.collection('users').updateOne(
      { email: 'admin@example.com' },
      {
        $setOnInsert: {
          name: 'Администратор', email: 'admin@example.com', group_name: 'ББМО-01-23',
          role: 'admin', password: await bcrypt.hash('admin123', 10), created_at: new Date(),
        },
      },
      { upsert: true },
    );
  },
  async down(db) {
    await db.collection('users').deleteOne({ email: 'admin@example.com' });
  },
};
