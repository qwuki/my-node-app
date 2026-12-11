const fs = require('fs');
const path = require('path');
const { validateName, validateType, buildTemplate, createProjectFiles } = require('../../services/projectService');
const { AppError } = require('../../utils/errors');
const { mkTmp, rmTmp } = require('../helpers');

describe('projectService', () => {
  test('validateName принимает корректное имя', () => expect(validateName('my-app_1')).toBe('my-app_1'));
  test.each(['', '-bad', 'a b', 'имя', undefined])('validateName отклоняет %p', (v) => {
    expect(() => validateName(v)).toThrow(AppError);
  });
  test('validateType принимает cli и отклоняет unknown', () => {
    expect(validateType('cli')).toBe('cli');
    expect(() => validateType('unknown')).toThrow(/недопустимый тип/);
  });
  test('buildTemplate — чистая функция, возвращает нужные файлы', () => {
    const t = buildTemplate('demo', 'lib');
    expect(Object.keys(t)).toEqual(expect.arrayContaining(['package.json', 'config.json', 'src/index.js']));
    expect(JSON.parse(t['config.json'])).toMatchObject({ name: 'demo', type: 'lib' });
  });
  describe('createProjectFiles (tmp-каталог)', () => {
    let tmp;
    beforeEach(() => (tmp = mkTmp()));
    afterEach(() => rmTmp(tmp));
    test('создаёт файлы проекта', () => {
      const { dir } = createProjectFiles('demo', 'cli', { baseDir: tmp });
      expect(fs.existsSync(path.join(dir, 'src', 'index.js'))).toBe(true);
    });
    test('не перезаписывает существующий каталог без force', () => {
      createProjectFiles('demo', 'cli', { baseDir: tmp });
      expect(() => createProjectFiles('demo', 'cli', { baseDir: tmp })).toThrow(/уже существует/);
      expect(() => createProjectFiles('demo', 'cli', { baseDir: tmp, force: true })).not.toThrow();
    });
  });
});
