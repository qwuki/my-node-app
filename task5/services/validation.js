const GROUP_RE = /^ББМО-\d{2}-\d{2}$/;

class ValidationError extends Error {
  constructor(message) { super(message); this.name = 'ValidationError'; }
}

function validateStudent(d, { partial = false } = {}) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw new ValidationError('Ожидается JSON-объект');
  const has = (k) => d[k] !== undefined;
  if (!partial || has('name')) {
    if (typeof d.name !== 'string' || d.name.trim().length < 2 || d.name.trim().length > 100)
      throw new ValidationError('name: строка от 2 до 100 символов');
  }
  if (!partial || has('group_name')) {
    if (typeof d.group_name !== 'string' || !GROUP_RE.test(d.group_name))
      throw new ValidationError('group_name: формат ББМО-XX-XX');
  }
  if (!partial || has('course')) {
    if (!Number.isInteger(d.course) || d.course < 1 || d.course > 4)
      throw new ValidationError('course: целое число от 1 до 4');
  }
  if (has('grade') && d.grade !== null) {
    if (typeof d.grade !== 'number' || d.grade < 0 || d.grade > 5)
      throw new ValidationError('grade: число от 0 до 5 или null');
  }
}

function validateGroup(d) {
  if (!d || typeof d.name !== 'string' || !GROUP_RE.test(d.name))
    throw new ValidationError('name: формат ББМО-XX-XX');
}

function parseId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw new ValidationError('id должен быть положительным целым');
  return id;
}

function notFound(what) {
  const e = new Error(`${what} не найден`);
  e.status = 404; e.expose = true; e.name = 'NotFound';
  return e;
}

module.exports = { ValidationError, validateStudent, validateGroup, parseId, notFound };
