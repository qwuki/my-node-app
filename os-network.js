'use strict';
// ЛР №18, Задание 3: сетевые интерфейсы и пользователь
const { GROUP, getNetworkInfo, getUserInfo } = require('./sysinfo');

// --- Сеть ---
const net = getNetworkInfo();
console.log('=== Сетевые интерфейсы ===');
for (const itf of net.interfaces) {
  console.log(`Интерфейс: ${itf.name}`);
  for (const a of itf.addresses) console.log(`  ${a.family}: ${a.address}`);
  // MAC маскируется (безопасность): остаются только первые три байта (производитель)
  const mac = itf.addresses[0] ? itf.addresses[0].macMasked : 'н/д';
  console.log(`  MAC: ${mac}`);
  console.log(`  Внутренний: ${itf.internal ? 'да' : 'нет'}`);
  console.log('');
}
console.log(`Всего интерфейсов: ${net.total}`);
console.log(net.primary ? `Основной интерфейс: ${net.primary.name} (${net.primary.address})` : 'Основной интерфейс: не найден (нет внешнего IPv4)');

// --- Пользователь ---
const user = getUserInfo();
console.log('\n=== Информация о пользователе ===');
console.log(`Имя пользователя: ${user.username}`);
console.log(`UID: ${user.isUnix ? user.uid : 'н/д (Windows)'}`);
console.log(`GID: ${user.isUnix ? user.gid : 'н/д (Windows)'}`);
console.log(`Домашняя директория: ${user.homedir}`);
console.log(`Оболочка по умолчанию: ${user.shell || 'н/д (Windows)'}`);
console.log(`Группа: ${GROUP}`);

// Проверка root: на UNIX — UID 0; на Windows понятие root отсутствует
if (!user.isUnix) {
  console.log('Проверка root: не применимо (Windows, UID не используется)');
} else if (user.isRoot) {
  console.log('Проверка root: ДА');
  console.error(`⚠ Для группы ${GROUP} запуск от имени root запрещён!`);
  process.exitCode = 1;
} else {
  console.log('Проверка root: нет');
}
