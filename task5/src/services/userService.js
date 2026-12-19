// Сервисный слой: бизнес-логика (не знает про HTTP).
const bcrypt = require('bcryptjs');
const User = require('../models/user');
const schemas = require('../schemas/user');
const notification = require('./notificationService');

const ts = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
const log = (msg) => console.log(`[${ts()}] [SERVICE] ${msg}`);
const httpError = (status, message) => Object.assign(new Error(message), { status });
// не отдаём наружу хэши паролей и служебные поля
const pub = (u) => { if (!u) return u; const { password, refreshTokenHash, ...rest } = u; return rest; };

module.exports = {
  async list(db, q = {}) {
    const { data, total } = await User.findAll(db, q);
    const limit = q.limit || 10;
    const page = q.page || 1;
    return { data: data.map(pub), pagination: { total, page, limit, pages: Math.ceil(total / limit) } };
  },

  async get(db, id) {
    log(`Получение пользователя ${id}`);
    if (!User.toObjectId(id)) throw httpError(400, 'Invalid id');
    const user = await User.findById(db, id);
    if (!user) throw httpError(404, 'User not found');
    return pub(user);
  },

  async create(db, data) {
    log(`Создание пользователя: ${data.email}`);
    if (await User.findByEmail(db, data.email)) throw httpError(409, 'Email already exists');
    const doc = { ...data };
    if (doc.password) { doc.password = await bcrypt.hash(doc.password, 10); log('Пароль хэширован (bcrypt)'); }
    const r = await User.create(db, doc);
    const user = { _id: r.insertedId, ...doc };
    notification.userChanged('created', user);
    return pub(user);
  },

  async update(db, id, data) {
    log(`Обновление пользователя ${id}`);
    if (!User.toObjectId(id)) throw httpError(400, 'Invalid id');
    if (data.email) {
      const same = await User.findByEmail(db, data.email);
      if (same && String(same._id) !== id) throw httpError(409, 'Email already exists');
    }
    const doc = { ...data };
    if (doc.password) doc.password = await bcrypt.hash(doc.password, 10);
    const user = await User.update(db, id, doc);
    if (!user) throw httpError(404, 'User not found');
    notification.userChanged('updated', user);
    return pub(user);
  },

  async remove(db, id) {
    log(`Удаление (soft delete) пользователя ${id}`);
    if (!User.toObjectId(id)) throw httpError(400, 'Invalid id');
    const r = await User.softDelete(db, id);
    if (!r.modifiedCount) throw httpError(404, 'User not found');
    notification.userChanged('deleted', { _id: id });
  },

  async restore(db, id) {
    log(`Восстановление пользователя ${id}`);
    const r = await User.restore(db, id);
    if (!r.modifiedCount) throw httpError(404, 'User not found');
    return this.get(db, id);
  },

  async search(db, q) {
    if (!q || !q.trim()) throw httpError(400, 'Параметр q обязателен');
    return (await User.search(db, q)).map(pub);
  },

  async stats(db) {
    const r = await User.stats(db);
    const main = r.main[0] || { total: 0, avgAge: null };
    return {
      total: main.total,
      deleted: r.deleted[0] ? r.deleted[0].cnt : 0,
      averageAge: main.avgAge === null ? null : Number(main.avgAge.toFixed(1)),
      byGroup: Object.fromEntries(r.byGroup.map((g) => [g._id, g.cnt])),
      byCourse: Object.fromEntries(r.byCourse.map((c) => [String(c._id), c.cnt])),
    };
  },

  async exportData(db, format = 'json') {
    log(`Экспорт данных (${format})`);
    const all = await User.exportAll(db);
    if (format === 'csv') {
      const head = '_id,name,email,group_name,age,course,deleted_at';
      const rows = all.map((u) => [u._id, u.name, u.email, u.group_name, u.age ?? '', u.course ?? '', u.deleted_at ?? '']
        .map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
      return [head, ...rows].join('\n');
    }
    return format === 'csv' ? all : all.map(pub);
  },

  async importData(db, list) {
    if (!Array.isArray(list) || !list.length) throw httpError(400, 'Ожидается непустой массив пользователей');
    log(`Импорт ${list.length} пользователей`);
    const docs = list.map((u, i) => {
      const { value, error } = schemas.create.validate(u, { stripUnknown: true });
      if (error) throw httpError(400, `[${i}] ${error.details[0].message}`);
      return { ...value, created_at: new Date() };
    });
    const r = await User.importMany(db, docs);
    return { imported: Object.keys(r.insertedIds).length };
  },
};
