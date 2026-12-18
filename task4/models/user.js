// Модель пользователя: только работа с MongoDB.
const { ObjectId } = require('mongodb');

const col = (db) => db.collection('users');
const toObjectId = (id) => (ObjectId.isValid(id) ? new ObjectId(id) : null);
const ts = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
const log = (msg) => console.log(`[${ts()}] [MODEL] ${msg}`);

const SORT_MAP = {
  name: { name: 1 }, '-name': { name: -1 },
  age: { age: 1 }, '-age': { age: -1 },
  created_at: { created_at: 1 }, '-created_at': { created_at: -1 },
};

function buildFilter({ group_name, course, age_min, age_max, search }) {
  const filter = {};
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
  findAll: async (db, options) => {
    const filter = buildFilter(options);
    const sort = SORT_MAP[options.sort] || SORT_MAP.created_at;
    const limit = options.limit;
    const skip = (options.page - 1) * limit;
    log(`find ${JSON.stringify(filter)} sort=${JSON.stringify(sort)} limit=${limit} skip=${skip}`);
    const [data, total] = await Promise.all([
      col(db).find(filter).sort(sort).skip(skip).limit(limit).toArray(),
      col(db).countDocuments(filter),
    ]);
    return { data, total };
  },
  findById: (db, id) => { log('findOne по _id'); return col(db).findOne({ _id: toObjectId(id) }); },
  findByEmail: (db, email) => { log('findOne по email'); return col(db).findOne({ email }); },
  create: (db, data) => { log('insertOne'); return col(db).insertOne({ ...data, created_at: new Date() }); },
  update: (db, id, data) => {
    log('findOneAndUpdate');
    return col(db).findOneAndUpdate(
      { _id: toObjectId(id) }, { $set: { ...data, updated_at: new Date() } }, { returnDocument: 'after' },
    );
  },
  delete: (db, id) => { log('deleteOne'); return col(db).deleteOne({ _id: toObjectId(id) }); },
  setRefreshToken: (db, id, hash) => {
    log('updateOne refreshTokenHash');
    return col(db).updateOne({ _id: toObjectId(id) }, { $set: { refreshTokenHash: hash } });
  },
  search: (db, q) => {
    log(`find $text "${q}"`);
    return col(db).find({ $text: { $search: q } }, { score: { $meta: 'textScore' } })
      .sort({ score: { $meta: 'textScore' } }).limit(50).toArray();
  },
  stats: async (db) => {
    log('aggregate stats ($facet)');
    const [r] = await col(db).aggregate([{
      $facet: {
        main: [{ $group: { _id: null, total: { $sum: 1 }, avgAge: { $avg: '$age' } } }],
        byGroup: [{ $group: { _id: '$group_name', cnt: { $sum: 1 } } }, { $sort: { _id: 1 } }],
        byCourse: [{ $group: { _id: '$course', cnt: { $sum: 1 } } }, { $sort: { _id: 1 } }],
      },
    }]).toArray();
    return r;
  },
  ensureIndexes: async (db) => {
    await col(db).createIndex({ email: 1 }, { unique: true });
    await col(db).createIndex({ name: 'text', email: 'text' });
    log('Индексы: email_1 (unique), name_text_email_text');
  },
};
