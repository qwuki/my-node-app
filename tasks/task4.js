#!/usr/bin/env node
// ЛР №17, Задание 4: chalk (цвета), ora (спиннеры), cli-progress (прогресс-бары), stdout/stderr
const { Command } = require('commander');
const chalk = require('chalk');
const ora = require('ora');
const cliProgress = require('cli-progress');
const fs = require('fs');
const path = require('path');

// Цвета нужны только когда ЛОГИ идут в терминал. Логи пишем в stderr, поэтому проверяем stderr.isTTY.
// Данные в stdout всегда без цветов (чтобы файл/конвейер не засорялись ANSI-кодами).
// NO_COLOR — стандартная переменная для отключения цветов.
const colorOn = Boolean(process.stderr.isTTY) && !process.env.NO_COLOR;
const c = new chalk.Instance({ level: colorOn ? 1 : 0 });

const log = {
  success: (m) => process.stderr.write(`${c.green('✔')} ${m}\n`),
  warn: (m) => process.stderr.write(`${c.yellow('⚠')} ${c.yellow(m)}\n`),
  error: (m) => process.stderr.write(`${c.red('✖')} ${c.red(m)}\n`),
  info: (m) => process.stderr.write(`${c.blue('ℹ')} ${c.blue(m)}\n`),
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const plural = (n, one, few, many) => {
  const m10 = n % 10, m100 = n % 100;
  return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? few : many;
};

const program = new Command();
program.name('my-cli').description('Форматированный вывод').version('1.0.0');

// ---------- Демонстрации ----------
program.command('colors').description('цветные сообщения (stderr)').action(() => {
  log.success('Операция выполнена успешно');
  log.warn('Предупреждение: диск почти заполнен');
  log.error('Ошибка: файл не найден');
  log.info('Информация: используется конфигурация по умолчанию');
});

program.command('spinner').description('демонстрация спиннера').action(async () => {
  const ok = ora({ text: 'Загрузка данных...', stream: process.stderr }).start();
  await sleep(1500);
  ok.succeed('Данные загружены'); // зелёная галочка
  const bad = ora({ text: 'Подключение к серверу...', stream: process.stderr }).start();
  await sleep(1500);
  bad.fail('Не удалось подключиться к серверу'); // красный крестик
  process.exitCode = 1;
});

program.command('progress').description('демонстрация прогресс-бара').option('-n, --count <n>', 'число элементов', (v) => parseInt(v, 10), 10).action(async (o) => {
  const bar = new cliProgress.SingleBar(
    { format: '[{bar}] {percentage}% | {value}/{total} | ETA: {eta_formatted}', barCompleteChar: '█', barIncompleteChar: '░', hideCursor: true, stream: process.stderr },
    cliProgress.Presets.shades_classic
  );
  bar.start(o.count, 0);
  for (let i = 1; i <= o.count; i++) {
    await sleep(300);
    bar.update(i);
  }
  bar.stop();
  log.success('Готово');
});

// ---------- Основная команда process ----------
program
  .command('process')
  .description('обработать файлы: результат (JSON) -> stdout, логи -> stderr')
  .requiredOption('-f, --files <files...>', 'список файлов')
  .option('-o, --output <path>', 'сохранить результат в файл вместо stdout')
  .option('-v, --verbose', 'показывать итоговые сообщения об успехе (по умолчанию — тишина)')
  .option('-q, --quiet', 'ничего не выводить в stderr, кроме ошибок')
  .option('--delay <ms>', 'искусственная задержка на файл, мс (чтобы увидеть спиннер/прогресс)', (v) => parseInt(v, 10), 0)
  .action(async (opts) => {
    const show = !opts.quiet && process.stderr.isTTY; // анимации только в интерактивном терминале
    const verbose = opts.verbose && !opts.quiet;

    // 1) Поиск файлов (спиннер)
    const spin = show ? ora({ text: 'Поиск файлов...', stream: process.stderr }).start() : null;
    await sleep(opts.delay);
    const found = opts.files.filter((f) => fs.existsSync(f));
    const missing = opts.files.filter((f) => !fs.existsSync(f));
    if (spin) (verbose ? spin.succeed(`Файлы найдены (${found.length} шт.)`) : spin.stop()); // stop() стирает спиннер: "Silence is Golden"
    else if (verbose) log.success(`Файлы найдены (${found.length} шт.)`);

    // 2) Обработка с прогресс-баром
    const bar = show && found.length ? new cliProgress.SingleBar(
      { format: '[{bar}] {percentage}% | {value}/{total} | ETA: {eta_formatted}', barCompleteChar: '█', barIncompleteChar: '░', hideCursor: true, stream: process.stderr },
      cliProgress.Presets.shades_classic) : null;
    if (bar) bar.start(found.length, 0);

    const results = [];
    const messages = [];
    for (const file of found) {
      await sleep(opts.delay);
      try {
        const text = fs.readFileSync(file, 'utf8');
        results.push({ file: path.basename(file), bytes: Buffer.byteLength(text), lines: text.split('\n').length, words: text.split(/\s+/).filter(Boolean).length });
        messages.push(['success', `Файл ${file} обработан`]);
      } catch (e) {
        messages.push(['error', `Файл ${file} не обработан: ${e.message}`]);
      }
      if (bar) bar.increment();
    }
    if (bar) bar.stop(); // сообщения печатаем ПОСЛЕ остановки бара, чтобы не ломать строку с \r

    for (const [level, msg] of messages) {
      if (level === 'error' || verbose) log[level](msg);
    }
    for (const f of missing) log.error(`Файл ${f} не найден`);
    if (missing.length) log.warn(`Пропущено ${missing.length} ${plural(missing.length, 'файл', 'файла', 'файлов')}. Обработано ${results.length} из ${opts.files.length}`);

    // 3) РЕЗУЛЬТАТ -> stdout (или в файл)
    const json = JSON.stringify({ processed: results.length, total: opts.files.length, files: results }, null, 2);
    if (opts.output) {
      fs.writeFileSync(opts.output, json + '\n');
      if (verbose) log.info(`Результат сохранён: ${opts.output}`);
    } else if (results.length) {
      process.stdout.write(json + '\n');
    }
    if (verbose && !missing.length) log.success('Обработка завершена');

    // код возврата: 0 — всё хорошо, 1 — были ошибки
    process.exitCode = missing.length || results.length < found.length ? 1 : 0;
  });

program.parseAsync(process.argv);
