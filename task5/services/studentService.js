const model = require('../models/studentModel');
const { validateStudent, parseId, notFound, ValidationError } = require('./validation');

const num = (v) => (v === null || v === undefined ? null : Number(v));

module.exports = {
  async list(db, q) {
    const limit = Math.min(Math.max(Number(q.limit) || 10, 1), 100);
    const offset = Math.max(Number(q.offset) || 0, 0);
    const course = q.course ? Number(q.course) : undefined;
    const { data, total } = await model.list(db, { limit, offset, group_name: q.group_name, course });
    return {
      data: data.map((s) => ({ ...s, grade: num(s.grade) })),
      pagination: { total, limit, offset, pages: Math.ceil(total / limit) },
    };
  },

  async get(db, rawId) {
    const s = await model.findById(db, parseId(rawId));
    if (!s) throw notFound('Студент');
    return { ...s, grade: num(s.grade) };
  },

  async create(db, body) {
    validateStudent(body);
    const id = await model.insert(db, body);
    return this.get(db, id);
  },

  async update(db, rawId, body) {
    const id = parseId(rawId);
    validateStudent(body, { partial: true });
    const fields = {};
    for (const k of ['name', 'group_name', 'course', 'grade']) if (body[k] !== undefined) fields[k] = body[k];
    if (!Object.keys(fields).length) throw new ValidationError('Нет полей для обновления');
    const affected = await model.update(db, id, fields);
    if (!affected) throw notFound('Студент');
    return this.get(db, id);
  },

  async remove(db, rawId) {
    if (!(await model.remove(db, parseId(rawId)))) throw notFound('Студент');
  },

  async batch(db, body) {
    if (!Array.isArray(body) || body.length === 0) throw new ValidationError('Ожидается непустой массив');
    if (body.length > 500) throw new ValidationError('Максимум 500 записей за раз');
    body.forEach((s, i) => {
      try { validateStudent(s); } catch (e) { throw new ValidationError(`[${i}] ${e.message}`); }
    });
    // всё или ничего
    await db.transaction(async (conn) => {
      for (const s of body) await model.insert(conn, s);
    });
    return { created: body.length, transaction: 'committed' };
  },

  async stats(db) {
    const { main, groups, courses } = await model.stats(db);
    return {
      total: main.total,
      averageGrade: main.avg === null ? null : Number(Number(main.avg).toFixed(2)),
      minGrade: num(main.min),
      maxGrade: num(main.max),
      byGroup: Object.fromEntries(groups.map((g) => [g.group_name, g.cnt])),
      byCourse: Object.fromEntries(courses.map((c) => [c.course, c.cnt])),
    };
  },
};
