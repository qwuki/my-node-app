'use strict';
const out = require('../utils/output');
const { withSpinner } = require('../utils/spinner');
const { confirm, isInteractive } = require('../utils/prompt');
const { loadConfig } = require('../services/configService');
const { deploy, validateEnv, ENVIRONMENTS } = require('../services/deployService');
const { AppError } = require('../utils/errors');

function register(program) {
  program
    .command('deploy')
    .description('развёртывание проекта (production — с подтверждением или --force)')
    .option('-e, --env <env>', `окружение (${ENVIRONMENTS.join(', ')})`, 'staging')
    .option('-c, --config <path>', 'путь к файлу конфигурации', 'config.json')
    .option('-f, --force', 'не запрашивать подтверждение')
    .action(async (o) => {
      validateEnv(o.env);
      const config = loadConfig(o.config);

      if (o.env === 'production' && !o.force) {
        out.warn('Вы собираетесь развернуть проект в production!');
        if (!isInteractive()) {
          throw new AppError('требуется подтверждение развёртывания в production', { hint: 'Запустите с флагом --force (неинтерактивный режим)' });
        }
        if (!(await confirm('Продолжить?', false))) {
          out.info('Развёртывание отменено');
          return;
        }
      }
      const result = await withSpinner('Развёртывание...', () => deploy({ name: config.name, env: o.env }), 'Развёрнуто успешно');
      out.data(`URL: ${result.url}`);
    });
}
module.exports = { register };
