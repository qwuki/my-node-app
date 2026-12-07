const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { performance } = require('perf_hooks');

const DIR = './benchmark-data';
const DATA = 'x'.repeat(1024); // 1 КБ на файл
const file = (i) => path.join(DIR, `f${i}.txt`);

// --- 1. Синхронный вариант ---
async function runSync(n) {
  for (let i = 0; i < n; i++) fs.writeFileSync(file(i), DATA);
  for (let i = 0; i < n; i++) fs.readFileSync(file(i), 'utf8');
  for (let i = 0; i < n; i++) fs.unlinkSync(file(i));
}

// --- 2. Колбэки (параллельно, с помощью счётчика) ---
function parallelCb(n, fn) {
  return new Promise((resolve, reject) => {
    let left = n;
    for (let i = 0; i < n; i++) {
      fn(i, (err) => {
        if (err) return reject(err);
        if (--left === 0) resolve();
      });
    }
  });
}

async function runCallbacks(n) {
  await parallelCb(n, (i, cb) => fs.writeFile(file(i), DATA, cb));
  await parallelCb(n, (i, cb) => fs.readFile(file(i), 'utf8', (err) => cb(err)));
  await parallelCb(n, (i, cb) => fs.unlink(file(i), cb));
}

// --- 3. Промисы (Promise.all) ---
async function runPromises(n) {
  const range = Array.from({ length: n }, (_, i) => i);
  await Promise.all(range.map(i => fsp.writeFile(file(i), DATA)));
  await Promise.all(range.map(i => fsp.readFile(file(i), 'utf8')));
  await Promise.all(range.map(i => fsp.unlink(file(i))));
}

async function measure(name, fn, n, repeats = 5) {
  const times = [];
  for (let r = 0; r < repeats; r++) {
    const start = performance.now();
    await fn(n);
    times.push(performance.now() - start);
  }
  const avg = times.reduce((a, b) => a + b, 0) / times.length;
  return { name, avg: avg.toFixed(2), min: Math.min(...times).toFixed(2), max: Math.max(...times).toFixed(2) };
}

async function main() {
  fs.mkdirSync(DIR, { recursive: true });

  for (const n of [100, 1000]) {
    console.log(`\n=== ${n} файлов (запись + чтение + удаление), мс ===`);
    // прогрев
    await runSync(10); await runCallbacks(10); await runPromises(10);

    const results = [];
    results.push(await measure('Синхронно ', runSync, n));
    results.push(await measure('Колбэки   ', runCallbacks, n));
    results.push(await measure('Промисы   ', runPromises, n));
    console.table(results);
  }

  fs.rmSync(DIR, { recursive: true, force: true });
}

main().catch(console.error);