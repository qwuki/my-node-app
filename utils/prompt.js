'use strict';
// Подтверждение через inquirer (только в интерактивном терминале)
const inquirer = require('inquirer');

async function confirm(message, defaultValue = false) {
  const { ok } = await inquirer.prompt([{ type: 'confirm', name: 'ok', message, default: defaultValue }]);
  return ok;
}

const isInteractive = () => Boolean(process.stdin.isTTY && process.stdout.isTTY);

module.exports = { confirm, isInteractive };
