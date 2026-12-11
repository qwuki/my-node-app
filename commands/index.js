'use strict';
// Сборка программы commander: только регистрация команд
const { Command } = require('commander');
const pkg = require('../package.json');

function createProgram() {
  const program = new Command();
  program
    .name('my-cli')
    .description('CLI-приложение ЛР №17 (группа ББМО-01-23)')
    .version(pkg.version, '-V, --version', 'вывести версию')
    .showHelpAfterError('(используйте --help для справки)');

  require('./init').register(program);
  require('./build').register(program);
  require('./test').register(program);
  require('./deploy').register(program);
  return program;
}
module.exports = { createProgram };
