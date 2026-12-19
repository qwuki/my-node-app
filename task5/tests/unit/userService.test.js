// Юнит-тесты сервисного слоя (модель и уведомления замоканы, БД не нужна).
const bcrypt = require('bcryptjs');

jest.mock('../../src/models/user', () => ({
  findAll: jest.fn(), findById: jest.fn(), findByEmail: jest.fn(), create: jest.fn(),
  update: jest.fn(), softDelete: jest.fn(), restore: jest.fn(), search: jest.fn(),
  stats: jest.fn(), exportAll: jest.fn(), importMany: jest.fn(), toObjectId: jest.fn(),
}));
jest.mock('../../src/services/notificationService', () => ({ userChanged: jest.fn() }));

const User = require('../../src/models/user');
const notification = require('../../src/services/notificationService');
const service = require('../../src/services/userService');

const OID = '507f1f77bcf86cd799439011';
const db = {};

beforeEach(() => {
  jest.clearAllMocks();
  User.toObjectId.mockImplementation((id) => (/^[a-f0-9]{24}$/i.test(id) ? id : null));
});

const expectStatus = async (promise, status) => {
  await expect(promise).rejects.toMatchObject({ status });
};

describe('create', () => {
  test('хеширует пароль, сохраняет и уведомляет', async () => {
    User.findByEmail.mockResolvedValue(null);
    User.create.mockResolvedValue({ insertedId: 'new-id' });

    const r = await service.create(db, {
      name: 'Иван', email: 'ivan@example.com', group_name: 'ББМО-01-23', password: 'secret123',
    });

    expect(r._id).toBe('new-id');
    const saved = User.create.mock.calls[0][1];
    expect(saved.password).not.toBe('secret123');
    expect(await bcrypt.compare('secret123', saved.password)).toBe(true);
    expect(notification.userChanged).toHaveBeenCalledWith('created', expect.objectContaining({ email: 'ivan@example.com' }));
  });

  test('409 при занятом email', async () => {
    User.findByEmail.mockResolvedValue({ _id: OID });
    await expectStatus(service.create(db, { name: 'Иван', email: 'ivan@example.com', group_name: 'ББМО-01-23' }), 409);
  });
});

describe('get', () => {
  test('400 при некорректном id', async () => {
    await expectStatus(service.get(db, '999'), 400);
  });
  test('404 если не найден', async () => {
    User.findById.mockResolvedValue(null);
    await expectStatus(service.get(db, OID), 404);
  });
  test('возвращает пользователя', async () => {
    User.findById.mockResolvedValue({ _id: OID, name: 'Иван' });
    await expect(service.get(db, OID)).resolves.toMatchObject({ name: 'Иван' });
  });
});

describe('list', () => {
  test('формирует метаданные пагинации', async () => {
    User.findAll.mockResolvedValue({ data: [{ name: 'a' }], total: 25 });
    const r = await service.list(db, { page: 2, limit: 10 });
    expect(r.pagination).toEqual({ total: 25, page: 2, limit: 10, pages: 3 });
  });
});

describe('update', () => {
  test('409 если email занят другим пользователем', async () => {
    User.findByEmail.mockResolvedValue({ _id: '507f1f77bcf86cd799439012' });
    await expectStatus(service.update(db, OID, { email: 'x@example.com' }), 409);
  });
  test('404 если пользователь не найден', async () => {
    User.update.mockResolvedValue(null);
    await expectStatus(service.update(db, OID, { name: 'Новое' }), 404);
  });
  test('успешное обновление уведомляет', async () => {
    const updated = { _id: OID, name: 'Петр', email: 'p@example.com' };
    User.update.mockResolvedValue(updated);
    await expect(service.update(db, OID, { name: 'Петр' })).resolves.toEqual(updated);
    expect(notification.userChanged).toHaveBeenCalledWith('updated', updated);
  });
});

describe('remove / restore', () => {
  test('404 при удалении несуществующего', async () => {
    User.softDelete.mockResolvedValue({ modifiedCount: 0 });
    await expectStatus(service.remove(db, OID), 404);
  });
  test('soft delete уведомляет', async () => {
    User.softDelete.mockResolvedValue({ modifiedCount: 1 });
    await expect(service.remove(db, OID)).resolves.toBeUndefined();
    expect(notification.userChanged).toHaveBeenCalledWith('deleted', { _id: OID });
  });
  test('restore возвращает пользователя', async () => {
    User.restore.mockResolvedValue({ modifiedCount: 1 });
    User.findById.mockResolvedValue({ _id: OID, name: 'Иван' });
    await expect(service.restore(db, OID)).resolves.toMatchObject({ name: 'Иван' });
  });
});

describe('search', () => {
  test('400 на пустой запрос', async () => {
    await expectStatus(service.search(db, '  '), 400);
  });
  test('возвращает найденные документы', async () => {
    User.search.mockResolvedValue([{ name: 'Иван' }]);
    await expect(service.search(db, 'Иван')).resolves.toHaveLength(1);
  });
});

describe('stats', () => {
  test('преобразует агрегацию в отчёт', async () => {
    User.stats.mockResolvedValue({
      main: [{ total: 2, avgAge: 20.25 }], byGroup: [{ _id: 'ББМО-01-23', cnt: 2 }],
      byCourse: [{ _id: 2, cnt: 2 }], deleted: [{ cnt: 1 }],
    });
    const r = await service.stats(db);
    expect(r).toMatchObject({ total: 2, deleted: 1, averageAge: 20.3, byGroup: { 'ББМО-01-23': 2 }, byCourse: { 2: 2 } });
  });
});

describe('export / import', () => {
  test('экспорт в CSV и JSON', async () => {
    User.exportAll.mockResolvedValue([{ _id: OID, name: 'Иван', email: 'i@example.com', group_name: 'ББМО-01-23', age: 20, course: 2 }]);
    const csv = await service.exportData(db, 'csv');
    expect(csv.split('\n')[0]).toContain('_id,name,email');
    const json = await service.exportData(db, 'json');
    expect(json).toHaveLength(1);
  });
  test('импорт валидирует документы', async () => {
    await expectStatus(service.importData(db, [{ name: 'X', email: 'bad', group_name: 'ББМО-01-23' }]), 400);
  });
  test('импорт вставляет валидные документы', async () => {
    User.importMany.mockResolvedValue({ insertedIds: { 0: 'a', 1: 'b' } });
    const r = await service.importData(db, [
      { name: 'Иван', email: 'i@example.com', group_name: 'ББМО-01-23' },
      { name: 'Мария', email: 'm@example.com', group_name: 'ББМО-02-23' },
    ]);
    expect(r).toEqual({ imported: 2 });
  });
});
