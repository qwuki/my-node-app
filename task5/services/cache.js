// In-memory кэш с TTL (по умолчанию 60 секунд) и статистикой.
const config = require('../config');

const store = new Map();
const stats = { hits: 0, misses: 0, invalidations: 0 };

function get(key) {
  const item = store.get(key);
  if (!item) { stats.misses++; return undefined; }
  if (item.expiresAt < Date.now()) { store.delete(key); stats.misses++; return undefined; }
  stats.hits++;
  return item.value;
}

function set(key, value) {
  store.set(key, { value, expiresAt: Date.now() + config.cacheTtlMs });
}

function invalidate() {
  const n = store.size;
  store.clear();
  stats.invalidations += n;
  return n;
}

function snapshot() {
  for (const [key, item] of store) if (item.expiresAt < Date.now()) store.delete(key);
  return {
    entries: store.size,
    ttlSeconds: config.cacheTtlMs / 1000,
    ...stats,
    keys: [...store.keys()],
  };
}

module.exports = { get, set, invalidate, snapshot };
