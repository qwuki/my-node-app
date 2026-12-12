const { resolveUrl, validateEnv, deploy } = require('../../services/deployService');
const { parseTap } = require('../../services/testService');

describe('deployService', () => {
  test('resolveUrl', () => {
    expect(resolveUrl('app', 'production')).toBe('https://app.example.com');
    expect(resolveUrl('app', 'staging')).toBe('https://app-staging.example.com');
  });
  test('validateEnv отклоняет неизвестное окружение', () => expect(() => validateEnv('dev')).toThrow(/недопустимое окружение/));
  test('deploy возвращает URL (без задержки)', async () => {
    await expect(deploy({ name: 'app', env: 'production', delayMs: 0 })).resolves.toEqual({ url: 'https://app.example.com', env: 'production' });
  });
});

describe('testService.parseTap', () => {
  test('разбирает итоги TAP', () => {
    const r = parseTap('# tests 15\n# pass 14\n# fail 1\n# all files | 87.5 | 80');
    expect(r).toEqual({ total: 15, passed: 14, failed: 1, coverage: 87.5 });
  });
  test('пустой вывод -> нули', () => expect(parseTap('')).toEqual({ total: 0, passed: 0, failed: 0, coverage: null }));
});
