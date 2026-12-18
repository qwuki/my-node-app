// Модель: только SQL, только плейсхолдеры.
module.exports = {
  async list(db, { limit, offset, group_name, course }) {
    const where = [];
    const params = [];
    if (group_name) { where.push('group_name = ?'); params.push(group_name); }
    if (course) { where.push('course = ?'); params.push(course); }
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const [{ total }] = await db.query(`SELECT COUNT(*) AS total FROM students ${w}`, params);
    const data = await db.query(
      `SELECT * FROM students ${w} ORDER BY id LIMIT ? OFFSET ?`, [...params, limit, offset]);
    return { data, total };
  },
  async findById(db, id) {
    const rows = await db.query('SELECT * FROM students WHERE id = ?', [id]);
    return rows[0] || null;
  },
  async insert(db, s) {
    const r = await db.query(
      'INSERT INTO students (name, group_name, course, grade) VALUES (?, ?, ?, ?)',
      [s.name.trim(), s.group_name, s.course, s.grade ?? null]);
    return r.insertId;
  },
  async update(db, id, fields) {
    const keys = Object.keys(fields);
    const sets = keys.map((k) => `${k} = ?`).join(', ');
    const r = await db.query(`UPDATE students SET ${sets} WHERE id = ?`, [...keys.map((k) => fields[k]), id]);
    return r.affectedRows;
  },
  async remove(db, id) {
    const r = await db.query('DELETE FROM students WHERE id = ?', [id]);
    return r.affectedRows;
  },
  async stats(db) {
    const [main] = await db.query(
      'SELECT COUNT(*) AS total, AVG(grade) AS avg, MIN(grade) AS min, MAX(grade) AS max FROM students');
    const groups = await db.query('SELECT group_name, COUNT(*) AS cnt FROM students GROUP BY group_name');
    const courses = await db.query('SELECT course, COUNT(*) AS cnt FROM students GROUP BY course');
    return { main, groups, courses };
  },
};
