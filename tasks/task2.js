#!/usr/bin/env node
// ЛР №17, Задание 2: опции и флаги (commander)
const { Command } = require('commander');
const fs = require('fs');
const path = require('path');

const TYPES = ['html', 'pdf', 'json', 'csv'];
const program = new Command();

program
  .name('my-cli')
  .description('CLI-приложение для лабораторной работы №17')
  .version('1.0.0', '-V, --version', 'output the version number')
  .option('-v, --verbose', 'подробный вывод');

const fail = (msg) => {
  console.error(msg);
  process.exit(1);
};

// ---------- Генераторы отчётов ----------
const DATA = { lab: 17, student: 'Лискович Егор Вадимович', group: 'ББМО-01-23', variant: 10 };

// Минимальный валидный PDF (только латиница, чтобы не подключать шрифты)
function minimalPdf(text) {
  const stream = `BT /F1 14 Tf 72 720 Td (${text.replace(/[\\()]/g, '\\$&')}) Tj ET`;
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return out;
}

const generators = {
  html: () => `<!DOCTYPE html>\n<html lang="ru"><head><meta charset="utf-8"><title>Отчёт</title></head>\n<body><h1>Отчёт ЛР №${DATA.lab}</h1><p>${DATA.student}, ${DATA.group}</p></body></html>\n`,
  json: () => JSON.stringify(DATA, null, 2) + '\n',
  csv: () => `lab,student,group,variant\n${DATA.lab},"${DATA.student}",${DATA.group},${DATA.variant}\n`,
  pdf: () => minimalPdf(`Report: Lab ${DATA.lab} | Liskovich E.V. | BBMO-01-23`),
};

// ---------- Команда generate ----------
program
  .command('generate')
  .description('сгенерировать отчёт')
  .option('-t, --type <type>', 'тип отчёта', 'html')
  .option('-o, --output <path>', 'путь для сохранения')
  .option('-f, --force', 'перезаписать существующий файл')
  .option('--dry-run', 'показать что будет сделано без выполнения')
  .action((opts) => {
    const verbose = program.opts().verbose;
    const log = (m) => verbose && console.log(`[VERBOSE] ${m}`);

    // валидация значения опции
    if (!TYPES.includes(opts.type)) {
      fail(`Ошибка: недопустимый тип отчёта "${opts.type}".\nДопустимые значения: ${TYPES.join(', ')}`);
    }
    const output = opts.output || `./output.${opts.type}`;

    if (opts.dryRun) {
      console.log(`[DRY-RUN] Будет сгенерирован отчёт типа: ${opts.type}`);
      console.log(`[DRY-RUN] Файл будет сохранён в: ${output}`);
      console.log('[DRY-RUN] Действия не выполнены (режим проверки)');
      return;
    }

    log('Запуск генерации отчёта...');
    log(`Тип отчёта: ${opts.type}`);
    log(`Путь сохранения: ${output}`);

    if (fs.existsSync(output) && !opts.force) {
      fail(`Ошибка: файл "${output}" уже существует. Используйте --force для перезаписи.`);
    }
    fs.mkdirSync(path.dirname(path.resolve(output)), { recursive: true });
    fs.writeFileSync(output, generators[opts.type](), 'utf8');
    console.log(`Отчёт успешно сгенерирован: ${output}`);
  });

// ---------- Команда convert (json <-> csv) ----------
program
  .command('convert')
  .description('конвертировать файл')
  .requiredOption('-i, --input <path>', 'входной файл (.json или .csv)')
  .option('-o, --output <path>', 'выходной файл (по умолчанию — рядом с исходным)')
  .option('-f, --force', 'перезаписать существующий файл')
  .action((opts) => {
    const verbose = program.opts().verbose;
    if (!fs.existsSync(opts.input)) fail(`Ошибка: файл "${opts.input}" не найден`);
    const ext = path.extname(opts.input).toLowerCase();
    if (!['.json', '.csv'].includes(ext)) fail('Ошибка: поддерживаются только .json и .csv');

    const text = fs.readFileSync(opts.input, 'utf8');
    let result, outExt;
    try {
      if (ext === '.json') {
        const arr = JSON.parse(text);
        if (!Array.isArray(arr) || !arr.length) throw new Error('JSON должен быть непустым массивом объектов');
        const cols = Object.keys(arr[0]);
        const esc = (v) => (/[",\n]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ''));
        result = [cols.join(','), ...arr.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n') + '\n';
        outExt = '.csv';
      } else {
        const [head, ...rows] = text.trim().split(/\r?\n/);
        const cols = head.split(',');
        result = JSON.stringify(rows.map((r) => Object.fromEntries(r.split(',').map((v, i) => [cols[i], v]))), null, 2) + '\n';
        outExt = '.json';
      }
    } catch (e) {
      fail(`Ошибка: не удалось прочитать файл: ${e.message}`);
    }
    const output = opts.output || opts.input.replace(/\.[^.]+$/, outExt);
    if (fs.existsSync(output) && !opts.force) fail(`Ошибка: файл "${output}" уже существует. Используйте --force.`);
    fs.writeFileSync(output, result, 'utf8');
    if (verbose) console.log(`[VERBOSE] ${opts.input} (${ext}) -> ${output} (${outExt})`);
    console.log(`Файл конвертирован: ${output}`);
  });

program.parse(process.argv);
