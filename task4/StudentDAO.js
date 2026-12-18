const GROUP_RE = /^ББМО-\d{2}-\d{2}$/;

const SORT_MAP = {
  name_asc: 'name ASC',
  name_desc: 'name DESC',
  grade_asc: 'grade ASC',
  grade_desc: 'grade DESC',
  created_asc: 'created_at ASC, id ASC',
  created_desc: 'created_at DESC, id DESC',
};

class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
  }
}

class StudentDAO {
  constructor(pool) {
    this.pool = pool;
  }

  // ---------- валидация ----------
  static validate(data, { partial = false } = {}) {
    const d = data || {};
    const has = (k) => d[k] !== undefined;

    if (!partial || has('name')) {
      if (typeof d.name !== 'string' || !d.name.trim()) throw new ValidationError('name обязательно');
      const len = d.name.trim().length;
      if (len < 2) throw new ValidationError('name слишком короткое (мин. 2 символа)');
      if (len > 100) throw new ValidationError('name слишком длинное (макс. 100 символов)');
    }
    if (!partial || has('group_name')) {
      if (typeof d.group_name !== 'string' || !d.group_name) throw new ValidationError('group_name обязательно');
      if (!GROUP_RE.test(d.group_name)) throw new ValidationError('group_name не соответствует формату ББМО-XX-XX');
    }
    if (!partial || has('course')) {
      if (!Number.isInteger(d.course) || d.course < 1 || d.course > 4)
        throw new ValidationError('course должен быть целым числом от 1 до 4');
    }
    if (has('grade') && d.grade !== null) {
      if (typeof d.grade !== 'number' || Number.isNaN(d.grade) || d.grade < 0 || d.grade > 5)
        throw new ValidationError('grade должна быть числом от 0 до 5 или NULL');
    }
  }

  // ---------- CRUD ----------
  async create(data) {
    StudentDAO.validate(data);
    const [res] = await this.pool.query(
      'INSERT INTO students (name, group_name, course, grade) VALUES (?, ?, ?, ?)',
      [data.name.trim(), data.group_name, data.course, data.grade ?? null]
    );
    return this.findById(res.insertId);
  }

  async findById(id) {
    const [rows] = await this.pool.query('SELECT * FROM students WHERE id = ?', [id]);
    return rows[0] || null;
  }

  async findAll(options = {}) {
    const limit = Math.max(1, Math.min(Number(options.limit) || 10, 1000));
    const offset = Math.max(0, Number(options.offset) || 0);

    const where = [];
    const params = [];
    if (options.group_name) { where.push('group_name = ?'); params.push(options.group_name); }
    if (options.course) { where.push('course = ?'); params.push(Number(options.course)); }
    if (options.grade_min !== undefined) { where.push('grade >= ?'); params.push(Number(options.grade_min)); }
    if (options.grade_max !== undefined) { where.push('grade <= ?'); params.push(Number(options.grade_max)); }
    const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';

    // ORDER BY нельзя передать плейсхолдером, поэтому только белый список
    const orderSql = SORT_MAP[options.sort] || 'id ASC';

    const [[{ total }]] = await this.pool.query(
      `SELECT COUNT(*) AS total FROM students ${whereSql}`, params);
    const [rows] = await this.pool.query(
      `SELECT * FROM students ${whereSql} ORDER BY ${orderSql} LIMIT ? OFFSET ?`,
      [...params, limit, offset]);

    return {
      data: rows,
      total,
      page: Math.floor(offset / limit) + 1,
      pages: Math.ceil(total / limit),
      limit,
      offset,
    };
  }

  async update(id, data) {
    StudentDAO.validate(data, { partial: true });
    const allowed = ['name', 'group_name', 'course', 'grade'];
    const fields = allowed.filter((k) => data[k] !== undefined);
    if (!fields.length) throw new ValidationError('нет полей для обновления');
    const sets = fields.map((k) => `${k} = ?`).join(', ');
    const values = fields.map((k) => (k === 'name' ? data[k].trim() : data[k]));
    const [res] = await this.pool.query(`UPDATE students SET ${sets} WHERE id = ?`, [...values, id]);
    return res.affectedRows ? this.findById(id) : null;
  }

  async delete(id) {
    const [res] = await this.pool.query('DELETE FROM students WHERE id = ?', [id]);
    return res.affectedRows > 0;
  }

  async search(query) {
    // экранируем спецсимволы LIKE
    const safe = String(query).replace(/[\\%_]/g, '\\$&');
    const [rows] = await this.pool.query(
      'SELECT * FROM students WHERE name LIKE ? ORDER BY name', [`%${safe}%`]);
    return rows;
  }

  async getStats() {
    const [[main]] = await this.pool.query(
      `SELECT COUNT(*) AS total, AVG(grade) AS avg_grade,
              MIN(grade) AS min_grade, MAX(grade) AS max_grade FROM students`);
    const [groups] = await this.pool.query(
      'SELECT group_name, COUNT(*) AS cnt FROM students GROUP BY group_name ORDER BY group_name');
    const [courses] = await this.pool.query(
      'SELECT course, COUNT(*) AS cnt FROM students GROUP BY course ORDER BY course');
    return {
      total: main.total,
      averageGrade: main.avg_grade === null ? null : Number(Number(main.avg_grade).toFixed(2)),
      minGrade: main.min_grade === null ? null : Number(main.min_grade),
      maxGrade: main.max_grade === null ? null : Number(main.max_grade),
      byGroup: Object.fromEntries(groups.map((g) => [g.group_name, g.cnt])),
      byCourse: Object.fromEntries(courses.map((c) => [c.course, c.cnt])),
    };
  }
}

module.exports = { StudentDAO, ValidationError };
