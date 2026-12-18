// Сервис аутентификации: регистрация, вход, refresh, logout.
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/user');
const config = require('../../../config');

const ts = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
const log = (msg) => console.log(`[${ts()}] [AUTH] ${msg}`);
const httpError = (status, message) => Object.assign(new Error(message), { status });
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

const signAccess = (u) => jwt.sign(
  { userId: String(u._id), email: u.email, role: u.role || 'user' },
  config.jwtSecret, { expiresIn: config.accessTtl, algorithm: 'HS256' },
);
const signRefresh = (u) => jwt.sign(
  { userId: String(u._id), type: 'refresh' },
  config.jwtRefreshSecret, { expiresIn: config.refreshTtl, algorithm: 'HS256' },
);

module.exports = {
  async register(db, data) {
    log(`Регистрация: ${data.email}`);
    if (await User.findByEmail(db, data.email)) throw httpError(409, 'Email already exists');
    const passwordHash = await bcrypt.hash(data.password, 10); // bcrypt, 10 раундов
    const r = await User.create(db, { ...data, password: passwordHash, role: 'user' });
    const user = { _id: r.insertedId, ...data, role: 'user' };
    const accessToken = signAccess(user);
    const refreshToken = signRefresh(user);
    await User.setRefreshToken(db, user._id, sha256(refreshToken));
    return { data: { userId: String(user._id), email: user.email }, accessToken, refreshToken };
  },

  async login(db, email, password) {
    log(`Попытка входа: ${email}`);
    const user = await User.findByEmail(db, email);
    const ok = user && user.password && (await bcrypt.compare(password, user.password));
    if (!ok) {
      log(`Неудачный вход: ${email}`);
      throw httpError(401, 'Invalid credentials'); // без деталей
    }
    log(`Успешный вход: ${email} (role=${user.role || 'user'})`);
    const accessToken = signAccess(user);
    const refreshToken = signRefresh(user);
    await User.setRefreshToken(db, user._id, sha256(refreshToken));
    return { accessToken, refreshToken, expiresIn: 900 };
  },

  async refresh(db, token) {
    log('Обновление токена');
    if (!token) throw httpError(401, 'Refresh token required');
    let payload;
    try { payload = jwt.verify(token, config.jwtRefreshSecret, { algorithms: ['HS256'] }); }
    catch { throw httpError(401, 'Invalid refresh token'); }
    const user = await User.findById(db, payload.userId);
    if (!user || !user.refreshTokenHash || user.refreshTokenHash !== sha256(token)) {
      throw httpError(401, 'Refresh token revoked');
    }
    const accessToken = signAccess(user);
    const refreshToken = signRefresh(user);
    await User.setRefreshToken(db, user._id, sha256(refreshToken)); // ротация
    return { accessToken, refreshToken, expiresIn: 900 };
  },

  async logout(db, token) {
    log('Выход');
    if (!token) throw httpError(401, 'Refresh token required');
    let payload;
    try { payload = jwt.verify(token, config.jwtRefreshSecret, { algorithms: ['HS256'] }); }
    catch { throw httpError(401, 'Invalid refresh token'); }
    await User.setRefreshToken(db, payload.userId, null);
    return { loggedOut: true };
  },
};
