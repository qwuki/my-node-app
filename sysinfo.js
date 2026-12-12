'use strict';
// Общий модуль для ЛР №18: сбор данных через встроенный модуль os.
// Скрипты os-info.js, os-resources.js, os-network.js и os-monitor.js используют его функции.
const os = require('os');

const GROUP = 'ББМО-01-23';
const GB = 1024 ** 3;

// ---------- Вспомогательные ----------
const pad2 = (n) => String(n).padStart(2, '0');

// Время в формате YYYY-MM-DD HH:MM:SS (локальное)
function timestamp(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ` +
    `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

// Аргументы вида --key=value или --flag -> { key: 'value', flag: true }
function parseArgs(argv) {
  const out = {};
  for (const a of argv) {
    const m = a.match(/^--([^=]+)(?:=(.*))?$/);
    if (m) out[m[1]] = m[2] === undefined ? true : m[2];
  }
  return out;
}

// 12345 сек -> "3 ч 25 мин 45 сек" (дни — если больше суток)
function formatUptime(totalSec) {
  const s = Math.floor(totalSec);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const parts = [];
  if (d) parts.push(`${d} д`);
  parts.push(`${h} ч`, `${m} мин`, `${s % 60} сек`);
  return parts.join(' ');
}

// ---------- Задание 1: платформа ----------
function platformMessage(platform) {
  switch (platform) {
    case 'win32': return 'Вы работаете в Windows';
    case 'linux': return 'Вы работаете в Linux';
    case 'darwin': return 'Вы работаете в macOS';
    default: return 'Неизвестная платформа';
  }
}

function getBasicInfo() {
  return {
    platform: os.platform(),   // 'win32' | 'linux' | 'darwin' ...
    type: os.type(),           // 'Windows_NT' | 'Linux' | 'Darwin'
    arch: os.arch(),           // 'x64' | 'arm64' ...
    release: os.release(),     // версия ядра/ОС
    hostname: os.hostname(),
    uptimeSec: os.uptime(),
  };
}

// ---------- Задание 2: процессор, память, загрузка ----------
function getCpuInfo() {
  const cpus = os.cpus();
  const speeds = cpus.map((c) => c.speed); // МГц каждого логического ядра
  const avgSpeed = speeds.length ? Math.round(speeds.reduce((a, b) => a + b, 0) / speeds.length) : 0;
  return { count: cpus.length, model: cpus[0] ? cpus[0].model.trim() : 'неизвестно', speeds, avgSpeed };
}

function getMemoryInfo() {
  const total = os.totalmem();
  const free = os.freemem();
  const used = total - free;
  return {
    totalGB: total / GB,
    freeGB: free / GB,
    usedGB: used / GB,
    usedPercent: (used / total) * 100,
    freePercent: (free / total) * 100,
  };
}

// На Windows os.loadavg() всегда возвращает [0, 0, 0] — реальных данных нет
function getLoadAvg() {
  const available = os.platform() !== 'win32';
  return { available, values: os.loadavg() }; // [1 мин, 5 мин, 15 мин]
}

// ---------- Задание 3: сеть и пользователь ----------
// MAC: AA:BB:CC:DD:EE:FF -> AA:BB:CC:**:**:**
function maskMac(mac) {
  if (!mac) return 'н/д';
  const parts = mac.toUpperCase().split(':');
  return parts.map((p, i) => (i < 3 ? p : '**')).join(':');
}

// В разных версиях Node family — строка 'IPv4' или число 4
const familyName = (f) => (f === 4 || f === 'IPv4' ? 'IPv4' : 'IPv6');

function getNetworkInfo() {
  const raw = os.networkInterfaces();
  const interfaces = Object.entries(raw).map(([name, addrs]) => {
    const list = (addrs || []).map((a) => ({
      family: familyName(a.family),
      address: a.address,
      mac: a.mac,
      macMasked: maskMac(a.mac),
      internal: a.internal,
    }));
    return { name, internal: list.length > 0 && list.every((a) => a.internal), addresses: list };
  });

  // "Основной" интерфейс — первый с внешним (не loopback) IPv4-адресом
  let primary = null;
  for (const itf of interfaces) {
    const a = itf.addresses.find((x) => x.family === 'IPv4' && !x.internal);
    if (a) { primary = { name: itf.name, address: a.address }; break; }
  }
  return { interfaces, total: interfaces.length, primary };
}

function getUserInfo() {
  let u;
  try {
    u = os.userInfo(); // может бросить ошибку, если пользователя нет в /etc/passwd
  } catch (e) {
    u = { username: process.env.USER || process.env.USERNAME || 'неизвестно', uid: -1, gid: -1, homedir: os.homedir(), shell: null };
  }
  const isUnix = os.platform() !== 'win32';
  return {
    username: u.username,
    uid: isUnix ? u.uid : null,   // на Windows uid/gid равны -1
    gid: isUnix ? u.gid : null,
    homedir: u.homedir,
    shell: u.shell,               // на Windows — null
    isUnix,
    isRoot: isUnix ? u.uid === 0 : false,
  };
}

// ---------- Задание 4: загрузка CPU за интервал ----------
// Суммарные времена всех ядер: total — всё время, idle — простой
function cpuTimes() {
  let idle = 0, total = 0;
  for (const c of os.cpus()) {
    const t = c.times; // { user, nice, sys, idle, irq } в миллисекундах
    idle += t.idle;
    total += t.user + t.nice + t.sys + t.idle + t.irq;
  }
  return { idle, total };
}

// Загрузка = busy_diff / total_diff * 100, где busy = total - idle
function calcCpuLoad(prev, cur) {
  const totalDiff = cur.total - prev.total;
  const idleDiff = cur.idle - prev.idle;
  const busyDiff = totalDiff - idleDiff;
  const load = totalDiff > 0 ? (busyDiff / totalDiff) * 100 : 0;
  return { busyDiff, totalDiff, idleDiff, load };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Два замера os.cpus() с паузой между ними
async function measureCpuLoad(intervalMs = 1000) {
  const first = cpuTimes();
  await sleep(intervalMs);
  const second = cpuTimes();
  return { ...calcCpuLoad(first, second), first, second, intervalMs };
}

// "Слепок" системы: все данные заданий 1-3 в одном объекте
function collectSnapshot() {
  return {
    timestamp: timestamp(),
    group: GROUP,
    system: getBasicInfo(),
    cpu: getCpuInfo(),
    memory: getMemoryInfo(),
    loadavg: getLoadAvg(),
    network: getNetworkInfo(),
    user: getUserInfo(),
  };
}

module.exports = {
  GROUP, GB, timestamp, parseArgs, formatUptime, platformMessage,
  getBasicInfo, getCpuInfo, getMemoryInfo, getLoadAvg, maskMac,
  getNetworkInfo, getUserInfo, cpuTimes, calcCpuLoad, measureCpuLoad, collectSnapshot, sleep,
};
