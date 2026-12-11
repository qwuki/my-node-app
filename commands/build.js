'use strict';
const out = require('../utils/output');
const { withSpinner } = require('../utils/spinner');
const { build } = require('../services/buildService');

function register(program) {
  program
    .command('build')
    .description('сборка проекта')
    .option('-c, --config <path>', 'путь к файлу конфигурации', 'config.json')
    .option('--dry-run', 'показать, что будет сделано, без записи файлов')
    .action(async (o) => {
      const result = await withSpinner('Сборка проекта...', async () => {
        await new Promise((r) => setTimeout(r, 400)); // небольшая пауза, чтобы был виден спиннер
        return build({ configPath: o.config, dryRun: o.dryRun });
      }, (r) => `Сборка${r.dryRun ? ' (dry-run)' : ''} завершена за ${(r.durationMs / 1000 + 0.4).toFixed(1)}s`);

      if (result.dryRun) out.info(`Будет создан файл: ${result.output} (из ${result.files.length} файл(ов))`);
      out.data(`Результат: ${result.output}`);
    });
}
module.exports = { register };
