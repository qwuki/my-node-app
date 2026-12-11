#!/usr/bin/env node
// ЛР №17, Задание 3: интерактивный режим (inquirer) + неинтерактивный (флаги / stdin / CI)
const { Command } = require('commander');
const inquirer = require('inquirer');

const TYPE_LABELS = { web: 'Web-приложение', cli: 'CLI-утилита', lib: 'Библиотека', service: 'Микросервис' };
const OPTION_LABELS = { typescript: 'TypeScript', eslint: 'ESLint', prettier: 'Prettier', jest: 'Jest' };

const program = new Command();
program.name('my-cli').description('CLI с интерактивным режимом').version('1.0.0');

const fail = (msg) => {
  console.error(`Ошибка: ${msg}`);
  process.exit(1);
};

// Читаем данные из stdin (когда вывод другой программы передан через конвейер)
function readStdin() {
  return new Promise((resolve) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (c) => (data += c));
    process.stdin.on('end', () => resolve(data.trim()));
    process.stdin.on('error', () => resolve(''));
  });
}

program
  .command('init')
  .description('инициализировать проект')
  .option('-n, --name <name>', 'название проекта')
  .option('-t, --type <type>', `тип проекта (${Object.keys(TYPE_LABELS).join(', ')})`)
  .option('--typescript', 'добавить TypeScript')
  .option('--eslint', 'добавить ESLint')
  .option('--prettier', 'добавить Prettier')
  .option('--jest', 'добавить Jest')
  .option('--git', 'использовать Git')
  .option('--token <token>', 'токен доступа')
  .option('--no-interactive', 'отключить интерактивные вопросы (для CI/CD)') // создаёт opts.interactive (по умолчанию true)
  .action(async (opts) => {
    let { name, type } = opts;
    let { git, token } = opts;
    let options = Object.keys(OPTION_LABELS).filter((k) => opts[k]);

    // 1) stdin не терминал (конвейер) -> интерактивность отключается автоматически
    const piped = !process.stdin.isTTY;
    if (piped) {
      const text = await readStdin();
      if (text && !name) name = text.split(/\r?\n/)[0].trim();
    }
    const interactive = opts.interactive && !piped && process.stdout.isTTY;

    // 2) все обязательные данные уже есть во флагах -> диалог не нужен
    const haveAll = Boolean(name && type);

    if (!interactive || haveAll) {
      if (!name && !type) fail('в неинтерактивном режиме необходимо указать --name и --type');
      if (!name) fail('недостаточно данных. Укажите --name');
      if (!type) fail('недостаточно данных. Укажите --type');
    } else {
      // 3) интерактивный диалог — спрашиваем только то, чего нет
      const anyOptionFlag = options.length > 0;
      const answers = await inquirer.prompt([
        { type: 'input', name: 'name', message: 'Введите название проекта:', when: !name, validate: (v) => (v.trim() ? true : 'Название не может быть пустым') },
        { type: 'list', name: 'type', message: 'Выберите тип проекта:', when: !type, choices: Object.entries(TYPE_LABELS).map(([value, label]) => ({ name: label, value })) },
        { type: 'checkbox', name: 'options', message: 'Выберите дополнительные опции:', when: !anyOptionFlag, choices: Object.entries(OPTION_LABELS).map(([value, label]) => ({ name: label, value })) },
        { type: 'confirm', name: 'git', message: 'Использовать Git?', default: true, when: git === undefined },
        { type: 'password', name: 'token', message: 'Введите токен доступа:', mask: '*', when: token === undefined },
      ]);
      name = name || answers.name.trim();
      type = type || answers.type;
      if (answers.options) options = answers.options;
      if (answers.git !== undefined) git = answers.git;
      if (answers.token !== undefined) token = answers.token;
    }

    if (!TYPE_LABELS[type]) fail(`недопустимый тип "${type}". Допустимые: ${Object.keys(TYPE_LABELS).join(', ')}`);

    console.log(`✓ Проект "${name}" успешно инициализирован!`);
    console.log(`Тип: ${TYPE_LABELS[type]}`);
    console.log(`Опции: ${options.length ? options.map((o) => OPTION_LABELS[o]).join(', ') : 'нет'}`);
    console.log(`Git: ${git ? 'да' : 'нет'}`);
    if (token) console.log(`Токен: ${'*'.repeat(token.length)} (скрыт)`);
  });

program.parseAsync(process.argv);
