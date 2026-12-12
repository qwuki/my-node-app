'use strict';
// ЛР №18, Задание 1: базовая информация об ОС
const { GROUP, getBasicInfo, formatUptime, platformMessage } = require('./sysinfo');

const info = getBasicInfo();

console.log(`=== Информация о системе (группа ${GROUP}) ===`);
console.log(`Платформа: ${info.platform}`);
console.log(`Тип ОС: ${info.type}`);
console.log(`Архитектура: ${info.arch}`);
console.log(`Версия ОС: ${info.release}`);
console.log(`Имя хоста: ${info.hostname}`);
console.log(`Время работы: ${formatUptime(info.uptimeSec)} (${Math.floor(info.uptimeSec)} сек)`);

// Условный вывод по платформе
console.log(platformMessage(info.platform));
