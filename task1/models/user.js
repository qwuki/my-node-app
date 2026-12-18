// Модель пользователя: инкапсулирует работу с MongoDB.
const { ObjectId } = require('mongodb');

const EMAIL_RE = /^\S+@\S+\.\S+$/;
const GROUP_RE = /^ББМО-\d{2}-\d{2}$/;

const col = (db) => db.collection('users');

// Валидация на уровне модели. Возвращает массив ошибок [{field, message}].
function validate(data, { partial = false } = {}) {
  const errors = [];
  const d = data || {};
  const has = (k) => d[k] !== undefined;

  if (!partial || has('name')) {
    if (typeof d.name !== 'string') errors.push({ field: 'name', message: 'обязательное строковое поле' });
    else if (d.name.trim().length < 2) errors.push({ field: 'name', message: 'минимум 2 символа' });
  }
  if (!partial || has('email')) {
    if (typeof d.email !== 'string') errors.push({ field: 'email', message: 'обязательное строковое поле' });
    else if (!EMAIL_RE.test(d.email)) errors.push({ field: 'email', message: 'неверный формат' });
  }
  if (!partial || has('group_name')) {
    if (typeof d.group_name !== 'string') errors.push({ field: 'group_name', message: 'обязательное поле' });
    else if (!GROUP_RE.test(d.group_name)) errors.push({ field: 'group_name', message: 'формат ББМО-XX-XX' });
  }
  if (has('age')) {
    if (!Number.isInteger(d.age) || d.age < 16 || d.age > 100) errors.push({ field: 'age', message: 'целое число от 16 до 100' });
  }
  if (has('course')) {
    if (!Number.isInteger(d.course) || d.course < 1 || d.course > 4) errors.push({ field: 'course', message: 'целое число от 1 до 4' });
  }
  return errors;
}

const toObjectId = (id) => (ObjectId.isValid(id) ? new ObjectId(id) : null);

module.exports = {
  validate,
  toObjectId,
  findAll: (db) => col(db).find({}).sort({ _id: 1 }).toArray(),
  findById: (db, id) => col(db).findOne({ _id: toObjectId(id) }),
  findByEmail: (db, email) => col(db).findOne({ email }),
  create: (db, data) => col(db).insertOne({ ...data, created_at: new Date() }),
  update: (db, id, data) => col(db).findOneAndUpdate(
    { _id: toObjectId(id) }, { $set: { ...data, updated_at: new Date() } }, { returnDocument: 'after' },
  ),
  delete: (db, id) => col(db).deleteOne({ _id: toObjectId(id) }),
  ensureIndexes: (db) => col(db).createIndex({ email: 1 }, { unique: true }),
};
