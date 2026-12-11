'use strict';
const out = require('../utils/output');
const { withSpinner } = require('../utils/spinner');
const { runTests } = require('../services/testService');
const { AppError } = require('../utils/errors');

function register(program) {
  program
    .command('test')
    .description('запуск тестов проекта')
    .option('--coverage', 'показать покрытие кода')
    .action(async (o) => {
      const result = await withSpinner('Запуск тестов...', () => runTests({ coverage: o.coverage }),
        (r) => `Пройдено: ${r.passed}/${r.total} тестов`);
      if (result.coverage !== null) out.success(`Покрытие: ${Math.round(result.coverage)}%`);
      if (result.failed > 0) {
        throw new AppError(`провалено тестов: ${result.failed}`, { hint: 'Запустите "node --test" для подробностей' });
      }
    });
}
module.exports = { register };
