// Сервисный слой: бизнес-логика, не знает про HTTP.
const bcrypt = require('bcryptjs');
const User = require('../models/user');

const ts = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
const log = (msg) => console.log(`[${ts()}] [SERVICE] ${msg}`);

const httpError = (status, message) => Object.assign(new Error(message), { status });
// не отдаём наружу хэши паролей и служебные поля
const pub = (u) => { if (!u) return u; const { password, refreshTokenHash, ...rest } = u; return rest; };

module.exports = {
  async list(db) {
    log('Получение списка пользователей');
    return (await User.findAll(db)).map(pub);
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
    log('Проверка уникальности email');
    if (await User.findByEmail(db, data.email)) {
      log('Email уже существует');
      throw httpError(409, 'Email already exists');
    }
    const doc = { ...data };
    if (doc.password) {
      doc.password = await bcrypt.hash(doc.password, 10); // пароль не хранится в открытом виде
      log('Пароль хэширован (bcrypt, 10 раундов)');
    }
    const r = await User.create(db, doc);
    log(`Email отправлен: ${data.email}`); // имитация отправки письма
    return pub({ _id: r.insertedId, ...doc });
  },

  async update(db, id, data) {
    log(`Обновление пользователя ${id}`);
    if (!User.toObjectId(id)) throw httpError(400, 'Invalid id');
    if (data.email) {
      log('Проверка уникальности email');
      const same = await User.findByEmail(db, data.email);
      if (same && String(same._id) !== id) {
        log('Email уже существует');
        throw httpError(409, 'Email already exists');
      }
    }
    const doc = { ...data };
    if (doc.password) doc.password = await bcrypt.hash(doc.password, 10);
    const user = await User.update(db, id, doc);
    if (!user) throw httpError(404, 'User not found');
    return pub(user);
  },

  async remove(db, id) {
    log(`Удаление пользователя ${id}`);
    if (!User.toObjectId(id)) throw httpError(400, 'Invalid id');
    const r = await User.delete(db, id);
    if (!r.deletedCount) throw httpError(404, 'User not found');
  },
};
