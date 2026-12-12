'use strict';
// ЛР №18, Задание 2: процессор, память, средняя загрузка
// Запуск: node os-resources.js [--threshold=20]
// --threshold — порог свободной памяти в %, ниже которого выводится предупреждение
// (для скриншота предупреждения запустите с --threshold=90)
const { GROUP, parseArgs, getCpuInfo, getMemoryInfo, getLoadAvg } = require('./sysinfo');

const args = parseArgs(process.argv.slice(2));
const threshold = args.threshold !== undefined ? Number(args.threshold) : 20;
if (Number.isNaN(threshold)) {
  console.error('Ошибка: --threshold должен быть числом, например --threshold=20');
  process.exit(1);
}

// --- Процессор ---
const cpu = getCpuInfo();
console.log('=== Информация о процессоре ===');
console.log(`Количество логических ядер: ${cpu.count}`);
console.log(`Модель процессора: ${cpu.model}`);
cpu.speeds.forEach((s, i) => console.log(`  Ядро ${i}: ${s} МГц`));
console.log(`Средняя частота: ${cpu.avgSpeed} МГц`);

// --- Память ---
const mem = getMemoryInfo();
console.log('\n=== Информация о памяти ===');
console.log(`Общий объём: ${mem.totalGB.toFixed(2)} ГБ`);
console.log(`Свободно: ${mem.freeGB.toFixed(2)} ГБ (${mem.freePercent.toFixed(1)}%)`);
console.log(`Использовано: ${mem.usedGB.toFixed(2)} ГБ (${mem.usedPercent.toFixed(1)}%)`);

// --- Средняя загрузка ---
const load = getLoadAvg();
console.log('\n=== Средняя загрузка системы ===');
if (load.available) {
  const [m1, m5, m15] = load.values.map((v) => v.toFixed(2));
  console.log(`За 1 мин: ${m1} | за 5 мин: ${m5} | за 15 мин: ${m15}`);
  console.log(`Массив: [${load.values.map((v) => v.toFixed(2)).join(', ')}]`);
} else {
  console.log('Средняя загрузка (loadavg) недоступна в Windows: os.loadavg() возвращает [0, 0, 0]');
}

// --- Адаптивный вывод ---
console.log('');
console.log(`Группа: ${GROUP}`);
if (mem.freePercent < threshold) {
  console.log(`⚠ ВНИМАНИЕ: свободной памяти меньше ${threshold}% (сейчас ${mem.freePercent.toFixed(1)}%)`);
} else {
  console.log('Память в норме');
}
