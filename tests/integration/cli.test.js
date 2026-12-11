// Интеграционные тесты: запускаем настоящий CLI как дочерний процесс
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const pkg = require('../../package.json');
const { mkTmp, rmTmp } = require('../helpers');

const BIN = path.resolve(__dirname, '../../bin/my-cli.js');
const run = (args, { cwd, env } = {}) =>
  spawnSync('node', [BIN, ...args], { cwd, encoding: 'utf8', input: '', env: { ...process.env, NO_COLOR: '1', ...env } });

describe('CLI (интеграция)', () => {
  let tmp;
  beforeEach(() => (tmp = mkTmp()));
  afterEach(() => rmTmp(tmp));

  test('--help выводит справку', () => {
    const r = run(['--help']);
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/Usage: my-cli/);
    expect(r.stdout).toMatch(/init/);
  });
  test('--version выводит версию', () => {
    const r = run(['--version']);
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toBe(pkg.version);
  });
  test('неизвестная команда возвращает код 1', () => {
    const r = run(['bogus']);
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/unknown command/);
  });
  test('init создаёт проект', () => {
    const r = run(['init', '--name', 'app', '--type', 'cli', '--no-git'], { cwd: tmp });
    expect(r.status).toBe(0);
    expect(fs.existsSync(path.join(tmp, 'app', 'config.json'))).toBe(true);
  });
  test('init без --name -> код 1', () => expect(run(['init'], { cwd: tmp }).status).toBe(1));
  test('init с неверным типом -> код 1 и понятное сообщение', () => {
    const r = run(['init', '--name', 'app', '--type', 'zzz'], { cwd: tmp });
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/недопустимый тип/);
  });
  test('build с --dry-run не изменяет файлы', () => {
    run(['init', '--name', 'app', '--no-git'], { cwd: tmp });
    const proj = path.join(tmp, 'app');
    const r = run(['build', '--dry-run'], { cwd: proj });
    expect(r.status).toBe(0);
    expect(fs.existsSync(path.join(proj, 'dist'))).toBe(false);
  });
  test('build создаёт dist', () => {
    run(['init', '--name', 'app', '--no-git'], { cwd: tmp });
    const proj = path.join(tmp, 'app');
    expect(run(['build'], { cwd: proj }).status).toBe(0);
    expect(fs.existsSync(path.join(proj, 'dist', 'app.js'))).toBe(true);
  });
  test('test запускает тесты проекта', () => {
    run(['init', '--name', 'app', '--no-git'], { cwd: tmp });
    const r = run(['test'], { cwd: path.join(tmp, 'app') });
    expect(r.status).toBe(0);
    expect(r.stderr).toMatch(/Пройдено: 2\/2/);
  });
  test('production: краткая ошибка без стектрейса, код 1', () => {
    const r = run(['build'], { cwd: tmp, env: { NODE_ENV: 'production' } });
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/файл конфигурации не найден/);
    expect(r.stderr).not.toMatch(/\n\s+at /);
  });
  test('development: подробный стектрейс', () => {
    const r = run(['build'], { cwd: tmp, env: { NODE_ENV: 'development' } });
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/ENOENT/);
    expect(r.stderr).toMatch(/\n\s+at /);
  });
  test('deploy в production без --force в неинтерактивном режиме -> код 1', () => {
    run(['init', '--name', 'app', '--no-git'], { cwd: tmp });
    const r = run(['deploy', '--env', 'production'], { cwd: path.join(tmp, 'app') });
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/--force/);
  });
  test('deploy --force печатает URL в stdout', () => {
    run(['init', '--name', 'app', '--no-git'], { cwd: tmp });
    const r = run(['deploy', '--env', 'production', '--force'], { cwd: path.join(tmp, 'app') });
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/https:\/\/app\.example\.com/);
  });
});
