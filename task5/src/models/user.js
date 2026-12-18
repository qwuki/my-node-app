// Модель пользователя: MongoDB, soft delete, refresh-токены, импорт/экспорт.
const { ObjectId } = require('mongodb');
const metrics = require('../services/metrics');

const col = (db) => db.collection('users');
const toObjectId = (id) => (ObjectId.isValid(id) ? new ObjectId(id) : null);
const ts = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
const log = (msg) => console.log(`[${ts()}] [MODEL] ${msg}`);

// Обёртка: логирование + метрики каждой операции с БД.
function run(name, fn) {
  return async (...args) => {
    const t0 = Date.now();
    try {
      const r = await fn(...args);
      log(`${name} (${Date.now() - t0}ms)`);
      metrics.recordDb(Date.now() - t0, true);
      return r;
    } catch (e) {
      metrics.recordDb(Date.now() - t0, false);
      throw e;
    }
  };
}

const SORT_MAP = {
  name: { name: 1 }, '-name': { name: -1 },
  age: { age: 1 }, '-age': { age: -1 },
  created_at: { created_at: 1 }, '-created_at': { created_at: -1 },
};

function buildFilter({ group_name, course, age_min, age_max, search, includeDeleted } = {}) {
  const filter = includeDeleted ? {} : { deleted_at: { $exists: false } };
  if (group_name) filter.group_name = group_name;
  if (course) filter.course = course;
  if (age_min !== undefined || age_max !== undefined) {
    filter.age = {};
    if (age_min !== undefined) filter.age.$gte = age_min;
    if (age_max !== undefined) filter.age.$lte = age_max;
  }
  if (search) filter.$text = { $search: search };
  return filter;
}

module.exports = {
  toObjectId,
  buildFilter,
  findAll: run('find', async (db, options) => {
    const filter = buildFilter(options);
    const sort = SORT_MAP[options.sort] || SORT_MAP.created_at;
    const limit = options.limit || 10;
    const skip = ((options.page || 1) - 1) * limit;
    const [data, total] = await Promise.all([
      col(db).find(filter).sort(sort).skip(skip).limit(limit).toArray(),
      col(db).countDocuments(filter),
    ]);
    return { data, total };
  }),
  findById: run('findOne', (db, id) => col(db).findOne({ _id: toObjectId(id), deleted_at: { $exists: false } })),
  findByEmail: run('findOne email', (db, email) => col(db).findOne({ email, deleted_at: { $exists: false } })),
  create: run('insertOne', (db, data) => col(db).insertOne({ ...data, created_at: new Date() })),
  update: run('findOneAndUpdate', (db, id, data) => col(db).findOneAndUpdate(
    { _id: toObjectId(id), deleted_at: { $exists: false } },
    { $set: { ...data, updated_at: new Date() } },
    { returnDocument: 'after' },
  )),
  softDelete: run('updateOne soft delete', (db, id) => col(db).updateOne(
    { _id: toObjectId(id), deleted_at: { $exists: false } }, { $set: { deleted_at: new Date() } },
  )),
  restore: run('updateOne restore', (db, id) => col(db).updateOne(
    { _id: toObjectId(id) }, { $unset: { deleted_at: '' } },
  )),
  setRefreshToken: run('updateOne refreshTokenHash', (db, id, hash) => col(db).updateOne(
    { _id: toObjectId(id) }, { $set: { refreshTokenHash: hash } },
  )),
  search: run('find $text', (db, q) => col(db)
    .find({ $text: { $search: q }, deleted_at: { $exists: false } }, { score: { $meta: 'textScore' } })
    .sort({ score: { $meta: 'textScore' } }).limit(50).toArray()),
  stats: run('aggregate stats', async (db) => {
    const [r] = await col(db).aggregate([{
      $facet: {
        main: [{ $match: { deleted_at: { $exists: false } } }, { $group: { _id: null, total: { $sum: 1 }, avgAge: { $avg: '$age' } } }],
        byGroup: [{ $match: { deleted_at: { $exists: false } } }, { $group: { _id: '$group_name', cnt: { $sum: 1 } } }, { $sort: { _id: 1 } }],
        byCourse: [{ $match: { deleted_at: { $exists: false } } }, { $group: { _id: '$course', cnt: { $sum: 1 } } }, { $sort: { _id: 1 } }],
        deleted: [{ $match: { deleted_at: { $exists: true } } }, { $count: 'cnt' }],
      },
    }]).toArray();
    return r;
  }),
  exportAll: run('find export', (db) => col(db).find({}).sort({ _id: 1 }).toArray()),
  importMany: run('insertMany import', (db, docs) => col(db).insertMany(docs, { ordered: false })),
  ensureIndexes: async (db) => {
    await col(db).createIndex({ email: 1 }, { unique: true });
    await col(db).createIndex({ name: 'text', email: 'text' });
    await col(db).createIndex({ deleted_at: 1 });
    log('Индексы: email_1 (unique), name_text_email_text, deleted_at_1');
  },
};
