// Модель Student: валидация на уровне приложения + JSON Schema-валидатор коллекции MongoDB.
const GROUP_RE = /^ББМО-\d{2}-\d{2}$/;

class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
  }
}

const JSON_SCHEMA = {
  $jsonSchema: {
    bsonType: 'object',
    required: ['name', 'group_name', 'course'],
    properties: {
      name: { bsonType: 'string', minLength: 2, maxLength: 100, description: 'ФИО, 2-100 символов' },
      group_name: { bsonType: 'string', pattern: '^ББМО-[0-9]{2}-[0-9]{2}$' },
      course: { bsonType: 'int', minimum: 1, maximum: 4 },
      grade: { bsonType: ['double', 'int', 'decimal', 'null'], minimum: 0, maximum: 5 },
      email: { bsonType: 'string' },
      created_at: { bsonType: 'date' },
    },
  },
};

// Валидация на уровне приложения (до обращения к БД)
function validateStudent(data, { partial = false } = {}) {
  const d = data || {};
  const has = (k) => d[k] !== undefined;
  if (!partial || has('name')) {
    if (typeof d.name !== 'string' || d.name.trim().length < 2) throw new ValidationError('name обязательно, минимум 2 символа');
    if (d.name.trim().length > 100) throw new ValidationError('name максимум 100 символов');
  }
  if (!partial || has('group_name')) {
    if (typeof d.group_name !== 'string' || !GROUP_RE.test(d.group_name)) throw new ValidationError('group_name обязательно, формат ББМО-XX-XX');
  }
  if (!partial || has('course')) {
    if (!Number.isInteger(d.course) || d.course < 1 || d.course > 4) throw new ValidationError('course — целое число от 1 до 4');
  }
  if (has('grade') && d.grade !== null) {
    if (typeof d.grade !== 'number' || Number.isNaN(d.grade) || d.grade < 0 || d.grade > 5) throw new ValidationError('grade — число от 0 до 5 или null');
  }
  if (has('email') && d.email !== null && (typeof d.email !== 'string' || !/^\S+@\S+\.\S+$/.test(d.email))) {
    throw new ValidationError('email неверного формата');
  }
}

// Проверка на уровне MongoDB: JSON Schema-валидатор + индексы
async function ensureCollection(db) {
  const exists = await db.listCollections({ name: 'students' }).hasNext();
  if (!exists) {
    await db.createCollection('students', { validator: JSON_SCHEMA, validationLevel: 'moderate' });
  } else {
    await db.command({ collMod: 'students', validator: JSON_SCHEMA, validationLevel: 'moderate' });
  }
  const col = db.collection('students');
  await col.createIndex({ group_name: 1 });
  await col.createIndex({ name: 'text' });
  await col.createIndex({ email: 1 }, { unique: true, sparse: true });
}

module.exports = { validateStudent, ensureCollection, ValidationError, GROUP_RE, JSON_SCHEMA };
