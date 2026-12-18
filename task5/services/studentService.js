// Бизнес-логика работы со студентами.
const StudentDAO = require('../dao/studentDAO');
const { validateStudent, ValidationError } = require('../models/student');
const { getClient } = require('../config/db');

const dao = (db) => new StudentDAO(db);
const num = (v) => (v === null || v === undefined ? null : Number(v));

module.exports = {
  async list(db, q) {
    const limit = Math.min(Math.max(Number(q.limit) || 10, 1), 100);
    const offset = Math.max(Number(q.offset) || 0, 0);
    const { data, total } = await dao(db).findAll({
      limit, offset,
      group_name: q.group_name || undefined,
      course: q.course !== undefined && q.course !== '' ? q.course : undefined,
      gradeMin: q.grade_min !== undefined && q.grade_min !== '' ? q.grade_min : undefined,
      gradeMax: q.grade_max !== undefined && q.grade_max !== '' ? q.grade_max : undefined,
      sort: q.sort,
    });
    return {
      data: data.map((s) => ({ ...s, grade: num(s.grade) })),
      pagination: { total, limit, offset, pages: Math.ceil(total / limit) },
    };
  },

  async get(db, id) {
    const s = await dao(db).findById(id);
    if (!s) { const e = new Error('Студент не найден'); e.status = 404; throw e; }
    return { ...s, grade: num(s.grade) };
  },

  async create(db, body) {
    validateStudent(body);
    const s = await dao(db).create(body);
    return { ...s, grade: num(s.grade) };
  },

  async update(db, id, body) {
    validateStudent(body, { partial: true });
    const fields = {};
    for (const k of ['name', 'group_name', 'course', 'grade', 'email']) if (body[k] !== undefined) fields[k] = body[k];
    if (!Object.keys(fields).length) throw new ValidationError('Нет полей для обновления');
    const r = await dao(db).update(id, fields);
    if (!r.matchedCount) { const e = new Error('Студент не найден'); e.status = 404; throw e; }
    return this.get(db, id);
  },

  async remove(db, id) {
    const r = await dao(db).delete(id);
    if (!r.deletedCount) { const e = new Error('Студент не найден'); e.status = 404; throw e; }
  },

  async search(db, q) {
    if (!q || typeof q !== 'string' || !q.trim()) throw new ValidationError('Параметр q обязателен');
    return dao(db).search(q);
  },

  async stats(db) {
    const { main, groups, courses } = await dao(db).getStats();
    return {
      total: main.total,
      averageGrade: main.avg === undefined || main.avg === null ? null : Number(Number(main.avg).toFixed(2)),
      minGrade: num(main.min),
      maxGrade: num(main.max),
      byGroup: Object.fromEntries(groups.map((g) => [g._id, g.cnt])),
      byCourse: Object.fromEntries(courses.map((c) => [c._id, c.cnt])),
    };
  },

  // Массовая вставка в транзакции: при ошибке откатываются ВСЕ документы.
  async batch(db, body) {
    if (!Array.isArray(body) || body.length === 0) throw new ValidationError('Ожидается непустой массив');
    if (body.length > 500) throw new ValidationError('Максимум 500 записей за раз');
    body.forEach((s, i) => {
      try { validateStudent(s); } catch (e) { throw new ValidationError(`[${i}] ${e.message}`); }
    });
    const session = getClient().startSession();
    try {
      let inserted = 0;
      await session.withTransaction(async () => {
        inserted = await dao(db).batchCreate(body, session);
      });
      return { inserted, transaction: 'committed' };
    } catch (e) {
      e.transaction = 'rolled back';
      throw e;
    } finally {
      await session.endSession(); // обязательно
    }
  },
};
