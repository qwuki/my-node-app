// Модель пользователя: только работа с MongoDB, без HTTP и бизнес-логики.
const { ObjectId } = require('mongodb');

const col = (db) => db.collection('users');
const toObjectId = (id) => (ObjectId.isValid(id) ? new ObjectId(id) : null);
const ts = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
const log = (msg) => console.log(`[${ts()}] [MODEL] ${msg}`);

module.exports = {
  toObjectId,
  findAll: (db) => { log('find'); return col(db).find({}).sort({ _id: 1 }).toArray(); },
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
  ensureIndexes: (db) => col(db).createIndex({ email: 1 }, { unique: true }),
};
