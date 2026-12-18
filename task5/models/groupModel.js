module.exports = {
  list: (db) => db.query(
    `SELECT g.id, g.name, g.created_at, COUNT(s.id) AS students
     FROM \`groups\` g LEFT JOIN students s ON s.group_name = g.name
     GROUP BY g.id ORDER BY g.name`),
  async findById(db, id) {
    const rows = await db.query('SELECT * FROM `groups` WHERE id = ?', [id]);
    return rows[0] || null;
  },
  async insert(db, name) {
    const r = await db.query('INSERT INTO `groups` (name) VALUES (?)', [name]);
    return r.insertId;
  },
  students: (db, groupName) => db.query(
    'SELECT * FROM students WHERE group_name = ? ORDER BY name', [groupName]),
};
