const { AppError, formatError, handleFatal, fatalExit } = require('../../utils/errors');

const err = new AppError('файл не найден', { hint: 'Укажите --config', details: 'config.json отсутствует', cause: new Error('ENOENT: no such file') });

describe('errors', () => {
  const OLD = process.env.NODE_ENV;
  afterEach(() => { process.env.NODE_ENV = OLD; jest.restoreAllMocks(); process.exitCode = undefined; });

  test('production: краткое сообщение без стека', () => {
    process.env.NODE_ENV = 'production';
    const text = formatError(err).join('\n');
    expect(text).toContain('файл не найден');
    expect(text).toContain('Укажите --config');
    expect(text).not.toMatch(/\n\s+at /);
  });
  test('development: исходная ошибка и стектрейс', () => {
    process.env.NODE_ENV = 'development';
    const text = formatError(err).join('\n');
    expect(text).toContain('ENOENT: no such file');
    expect(text).toMatch(/\s+at /);
  });
  test('handleFatal пишет в stderr и ставит exitCode=1', () => {
    const w = jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
    handleFatal(err);
    expect(w).toHaveBeenCalled();
    expect(process.exitCode).toBe(1);
  });
  test('fatalExit вызывает process.exit(1) (перехвачен)', () => {
    jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const exit = jest.spyOn(process, 'exit').mockImplementation(() => {});
    fatalExit(new Error('boom'));
    expect(exit).toHaveBeenCalledWith(1);
  });
});
