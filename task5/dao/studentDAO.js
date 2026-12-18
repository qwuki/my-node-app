// Слой доступа к данным: инкапсулирует все запросы к MongoDB.
const { ObjectId } = require('mongodb');
const logger = require('../services/logger');
const metrics = require('../services/metrics');
const { ValidationError } = require('../models/student');

const SORT_MAP = {
  name: { name: 1 }, '-name': { name: -1 },
  grade: { grade: 1 }, '-grade': { grade: -1 },
  created_at: { created_at: 1 }, '-created_at': { created_at: -1 },
};

async function run(op, detail, fn) {
  const t0 = Date.now();
  try {
    const result = await fn();
    const ms = Date.now() - t0;
    metrics.record(ms, true);
    logger.sql(op, detail, ms);
    return result;
  } catch (e) {
    const ms = Date.now() - t0;
    metrics.record(ms, false);
    logger.sql(op, `${detail} ✖ ${e.message}`, ms);
    throw e;
  }
}

class StudentDAO {
  constructor(db) {
    this.col = db.collection('students');
  }

  static toObjectId(id) {
    if (!ObjectId.isValid(id)) throw new ValidationError('Некорректный id');
    return new ObjectId(id);
  }

  async create(data, session) {
    const doc = { ...data, created_at: new Date() };
    return run('insertOne', 'students', async () => {
      const r = await this.col.insertOne(doc, { session });
      return { ...doc, _id: r.insertedId };
    });
  }

  async findById(id) {
    const _id = StudentDAO.toObjectId(id);
    return run('findOne', 'students {_id}', () => this.col.findOne({ _id }));
  }

  async findAll({ limit = 10, offset = 0, group_name, course, gradeMin, gradeMax, sort = '-created_at' } = {}) {
    const filter = {};
    if (group_name) filter.group_name = group_name;
    if (course !== undefined) filter.course = Number(course);
    if (gradeMin !== undefined || gradeMax !== undefined) {
      filter.grade = {};
      if (gradeMin !== undefined) filter.grade.$gte = Number(gradeMin);
      if (gradeMax !== undefined) filter.grade.$lte = Number(gradeMax);
    }
    const order = SORT_MAP[sort] || SORT_MAP['-created_at'];
    const lim = Math.min(Math.max(Number(limit) || 10, 1), 100);
    const off = Math.max(Number(offset) || 0, 0);
    return run('find', `students ${JSON.stringify(filter)} sort=${sort} limit=${lim} offset=${off}`, async () => {
      const total = await this.col.countDocuments(filter);
      const data = await this.col.find(filter).sort(order).limit(lim).skip(off).toArray();
      return { data, total };
    });
  }

  async update(id, data) {
    const _id = StudentDAO.toObjectId(id);
    const $set = { ...data, updated_at: new Date() };
    delete $set._id;
    return run('updateOne', 'students {_id} $set', () => this.col.updateOne({ _id }, { $set }));
  }

  async delete(id) {
    const _id = StudentDAO.toObjectId(id);
    return run('deleteOne', 'students {_id}', () => this.col.deleteOne({ _id }));
  }

  async search(query) {
    return run('find', `students $text "${query}"`, () => this.col.find(
      { $text: { $search: String(query) } },
      { score: { $meta: 'textScore' } },
    ).sort({ score: { $meta: 'textScore' } }).limit(20).toArray());
  }

  async getStats() {
    return run('aggregate', 'students stats', async () => {
      const [facet] = await this.col.aggregate([{
        $facet: {
          main: [{ $group: { _id: null, total: { $sum: 1 }, avg: { $avg: '$grade' }, min: { $min: '$grade' }, max: { $max: '$grade' } } }],
          byGroup: [{ $group: { _id: '$group_name', cnt: { $sum: 1 } } }, { $sort: { _id: 1 } }],
          byCourse: [{ $group: { _id: '$course', cnt: { $sum: 1 } } }, { $sort: { _id: 1 } }],
        },
      }]).toArray();
      return { main: facet.main[0] || { total: 0 }, groups: facet.byGroup, courses: facet.byCourse };
    });
  }

  async batchCreate(docs, session) {
    const prepared = docs.map((d) => ({ ...d, created_at: new Date() }));
    return run('insertMany', `students (${prepared.length} документов, транзакция)`, async () => {
      const r = await this.col.insertMany(prepared, { session, ordered: true });
      return Object.keys(r.insertedIds).length;
    });
  }
}

module.exports = StudentDAO;
