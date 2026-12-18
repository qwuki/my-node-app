// Юнит-тесты Joi-схем.
const schemas = require('../../src/schemas/user');

describe('Joi-схемы', () => {
  test('валидный пользователь', () => {
    const { error } = schemas.create.validate({
      name: 'Иван', email: 'ivan@example.com', group_name: 'ББМО-01-23', age: 20, course: 2,
    });
    expect(error).toBeUndefined();
  });

  test('неверный email', () => {
    const { error } = schemas.create.validate({ name: 'Иван', email: 'invalid', group_name: 'ББМО-01-23' });
    expect(error.details[0].path).toContain('email');
  });

  test('неверный формат группы', () => {
    const { error } = schemas.create.validate({ name: 'Иван', email: 'i@example.com', group_name: 'ГРУППА-1' });
    expect(error.details[0].message).toContain('ББМО-XX-XX');
  });

  test('возраст вне диапазона', () => {
    const { error } = schemas.create.validate({ name: 'Иван', email: 'i@example.com', group_name: 'ББМО-01-23', age: 15 });
    expect(error.details[0].path).toContain('age');
  });

  test('query: page=0 отклоняется', () => {
    const { error } = schemas.query.validate({ page: 0 });
    expect(error.details[0].message).toContain('больше 0');
  });

  test('query: значения по умолчанию', () => {
    const { value } = schemas.query.validate({});
    expect(value).toMatchObject({ page: 1, limit: 10, sort: 'created_at' });
  });

  test('update: пустой объект отклоняется', () => {
    const { error } = schemas.update.validate({});
    expect(error).toBeDefined();
  });
});
