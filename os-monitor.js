'use strict';
// ЛР №18, Задание 4: мониторинг системы в реальном времени
// Запуск: node os-monitor.js [--snapshot] [--history] [--stress] [--interval=2000]
//   --snapshot  первичный сбор данных + расчёт загрузки CPU, затем выход
//   --history   каждая строка мониторинга на новой строке (удобно для скриншота)
//   --stress    запустить нагрузку на CPU, чтобы получить предупреждения
//   --interval  период обновления в мс (по умолчанию 2000)
//   --cpu-warn / --cpu-crit / --mem-warn  пороги (50 / 80 / 10)
const fs = require('fs');
const path = require('path');
const { Worker } = require('worker_threads');
const os = require('os');
const S = require('./sysinfo');

const args = S.parseArgs(process.argv.slice(2));
const num = (v, d) => (v !== undefined && !Number.isNaN(Number(v)) ? Number(v) : d);
const INTERVAL = num(args.interval, 2000);
const CPU_WARN = num(args['cpu-warn'], 50);
const CPU_CRIT = num(args['cpu-crit'], 80);
const MEM_WARN = num(args['mem-warn'], 10); // % свободной памяти
const LOG_FILE = path.join(__dirname, 'monitor.log');

// Запись аномалии в monitor.log: [YYYY-MM-DD HH:MM:SS] [ГРУППА] Предупреждение: ...
function logAnomaly(text) {
  const line = `[${S.timestamp()}] [${S.GROUP}] Предупреждение: ${text}\n`;
  try {
    fs.appendFileSync(LOG_FILE, line, 'utf8');
  } catch (e) {
    console.error(`\nНе удалось записать в monitor.log: ${e.message}`);
  }
}

// ---------- Режим --snapshot ----------
async function snapshotMode() {
  const snap = S.collectSnapshot();
  console.log(`=== Первичный сбор данных (${snap.timestamp}, группа ${snap.group}) ===`);
  console.log(JSON.stringify(snap, null, 2));

  console.log(`\n=== Расчёт загрузки CPU за интервал 1000 мс ===`);
  const r = await S.measureCpuLoad(1000);
  console.log(`Замер 1: total=${r.first.total}, idle=${r.first.idle}`);
  console.log(`Замер 2: total=${r.second.total}, idle=${r.second.idle}`);
  console.log(`total_diff = ${r.totalDiff}`);
  console.log(`idle_diff  = ${r.idleDiff}`);
  console.log(`busy_diff  = total_diff - idle_diff = ${r.busyDiff}`);
  console.log(`Загрузка = busy_diff / total_diff * 100 = ${r.busyDiff} / ${r.totalDiff} * 100 = ${r.load.toFixed(1)}%`);
}

// ---------- Нагрузка для демонстрации ----------
function startStress() {
  const n = os.cpus().length || 1;
  for (let i = 0; i < n; i++) {
    const w = new Worker('while (true) { Math.sqrt(Math.random()); }', { eval: true });
    w.unref(); // не мешаем завершению процесса
  }
}

// ---------- Режим мониторинга ----------
function monitorMode() {
  console.log(`Мониторинг (группа ${S.GROUP}). Ctrl+C для выхода.`);
  if (args.stress) {
    startStress();
    console.log(`[--stress] запущена нагрузка на ${os.cpus().length} ядер`);
  }

  let prev = S.cpuTimes();
  let warnings = 0;
  let lastLen = 0;

  const timer = setInterval(() => {
    const cur = S.cpuTimes();
    const { load } = S.calcCpuLoad(prev, cur);
    prev = cur;
    const mem = S.getMemoryInfo();

    let mark = '';
    const anomalies = [];
    if (load > CPU_CRIT) {
      mark = ' ⚠⚠';
      anomalies.push(`критическая загрузка CPU ${load.toFixed(1)}% (порог ${CPU_CRIT}%)`);
    } else if (load > CPU_WARN) {
      mark = ' ⚠';
      anomalies.push(`повышенная загрузка CPU ${load.toFixed(1)}% (порог ${CPU_WARN}%)`);
    }
    if (mem.freePercent < MEM_WARN) {
      mark += ' ⚠RAM';
      anomalies.push(`мало свободной памяти: ${mem.freePercent.toFixed(1)}% (порог ${MEM_WARN}%)`);
    }
    if (anomalies.length) {
      warnings++;
      anomalies.forEach(logAnomaly);
    }

    const line = `CPU: ${load.toFixed(1)}% | RAM: ${mem.usedPercent.toFixed(1)}% (${mem.freeGB.toFixed(2)} ГБ свободно)${mark}`;
    if (args.history) {
      console.log(line);
    } else {
      // \r возвращает курсор в начало строки; хвост старой строки затираем пробелами
      process.stdout.write('\r' + line.padEnd(lastLen));
      lastLen = line.length;
    }
  }, INTERVAL);

  // Корректное завершение по Ctrl+C
  process.on('SIGINT', () => {
    clearInterval(timer);
    console.log(`\nМониторинг остановлен. Предупреждений: ${warnings}`);
    process.exit(0);
  });
}

if (args.snapshot) snapshotMode();
else monitorMode();
