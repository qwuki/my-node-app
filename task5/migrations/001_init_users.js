// Миграция 001: коллекция users, JSON Schema-валидатор и индексы.
const JSON_SCHEMA = {
  $jsonSchema: {
    bsonType: 'object',
    required: ['name', 'email', 'group_name'],
    properties: {
      name: { bsonType: 'string', minLength: 2, maxLength: 100 },
      email: { bsonType: 'string', pattern: '^.+@.+\\..+$' },
      group_name: { bsonType: 'string', pattern: '^ББМО-[0-9]{2}-[0-9]{2}$' },
      age: { bsonType: ['int', 'null'], minimum: 16, maximum: 100 },
      course: { bsonType: ['int', 'null'], minimum: 1, maximum: 4 },
      role: { enum: ['user', 'admin', 'moderator'] },
      deleted_at: { bsonType: ['date', 'null'] },
    },
  },
};

module.exports = {
  async up(db) {
    await db.createCollection('users', { validator: JSON_SCHEMA, validationLevel: 'moderate' })
      .catch((e) => { if (e.codeName !== 'NamespaceExists') throw e; });
    const users = db.collection('users');
    await users.createIndex({ email: 1 }, { unique: true });
    await users.createIndex({ name: 'text', email: 'text' });
    await users.createIndex({ deleted_at: 1 });
    await users.createIndex({ group_name: 1, course: 1 });
  },
  async down(db) {
    await db.collection('users').drop();
  },
};
