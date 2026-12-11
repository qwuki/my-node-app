const fs = require('fs');
const path = require('path');
const { build } = require('../../services/buildService');
const { createProjectFiles } = require('../../services/projectService');
const { AppError } = require('../../utils/errors');
const { mkTmp, rmTmp } = require('../helpers');

describe('buildService', () => {
  let tmp, proj;
  beforeEach(() => {
    tmp = mkTmp();
    proj = createProjectFiles('demo', 'cli', { baseDir: tmp }).dir;
  });
  afterEach(() => rmTmp(tmp));

  test('build создаёт dist/<name>.js', () => {
    const r = build({ cwd: proj });
    expect(r.output).toBe(path.join('dist', 'demo.js'));
    expect(fs.existsSync(path.join(proj, r.output))).toBe(true);
  });
  test('build --dry-run не изменяет файлы', () => {
    build({ cwd: proj, dryRun: true });
    expect(fs.existsSync(path.join(proj, 'dist'))).toBe(false);
  });
  test('без config.json — AppError с подсказкой', () => {
    fs.unlinkSync(path.join(proj, 'config.json'));
    expect.assertions(3);
    try { build({ cwd: proj }); } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      expect(e.hint).toMatch(/--config/);
      expect(e.cause.code).toBe('ENOENT');
    }
  });
  test('некорректный JSON в конфиге', () => {
    fs.writeFileSync(path.join(proj, 'config.json'), '{bad');
    expect(() => build({ cwd: proj })).toThrow(/некорректный JSON/);
  });
});
