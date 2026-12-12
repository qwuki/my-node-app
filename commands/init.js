'use strict';
// Команда init — "тонкий" слой: флаги commander -> объект опций -> сервис
const out = require('../utils/output');
const { withSpinner } = require('../utils/spinner');
const svc = require('../services/projectService');
const { AppError } = require('../utils/errors');

function register(program) {
  program
    .command('init')
    .description('инициализация проекта')
    .requiredOption('-n, --name <name>', 'название проекта')
    .option('-t, --type <type>', `тип проекта (${svc.PROJECT_TYPES.join(', ')})`, 'cli')
    .option('-d, --dir <path>', 'каталог, где создать проект', process.cwd())
    .option('--no-git', 'не инициализировать Git-репозиторий')
    .option('--install', 'выполнить npm install')
    .option('-f, --force', 'перезаписать существующий каталог')
    .action(async (o) => {
      const { dir } = await withSpinner('Создание проекта...', async () =>
        svc.createProjectFiles(o.name, o.type, { baseDir: o.dir, force: o.force }), `Проект "${o.name}" создан`);

      if (o.install) await withSpinner('Установка зависимостей...', async () => svc.installDependencies(dir), 'Установлены зависимости');
      if (o.git) {
        if (svc.initGit(dir)) out.success('Инициализирован Git-репозиторий');
        else out.warn('Git не найден — репозиторий не создан');
      }
      out.data(`Проект готов к работе!\nКаталог: ${dir}`);
    });
}
module.exports = { register };
