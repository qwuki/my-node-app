'use strict';
// Сборка: склеивает src/*.js в dist/<name>.js
const fs = require('fs');
const path = require('path');
const { AppError } = require('../utils/errors');
const { loadConfig } = require('./configService');

function listSources(srcDir) {
  if (!fs.existsSync(srcDir)) throw new AppError(`каталог с исходниками не найден: ${path.basename(srcDir)}`);
  return fs.readdirSync(srcDir).filter((f) => f.endsWith('.js')).sort();
}

function build({ cwd = process.cwd(), configPath = 'config.json', dryRun = false } = {}) {
  const started = Date.now();
  const config = loadConfig(configPath, cwd);
  const srcDir = path.join(cwd, config.srcDir || 'src');
  const outDir = path.join(cwd, config.outDir || 'dist');
  const files = listSources(srcDir);
  if (!files.length) throw new AppError('в каталоге исходников нет .js файлов');

  const output = path.join(outDir, `${config.name}.js`);
  if (!dryRun) {
    const bundle = files.map((f) => `// ---- ${f} ----\n${fs.readFileSync(path.join(srcDir, f), 'utf8')}`).join('\n');
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(output, `// Сборка проекта ${config.name}\n${bundle}`, 'utf8');
  }
  return { name: config.name, files, output: path.relative(cwd, output), dryRun, durationMs: Date.now() - started };
}

module.exports = { build };
