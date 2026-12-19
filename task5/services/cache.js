const config = require('../config');
const { metrics } = require('./metrics');

class Cache {
  constructor(ttlMs) {
    this.ttl = ttlMs;
    this.store = new Map();
    this.invalidations = 0;
  }
  get(key) {
    const item = this.store.get(key);
    if (!item) { metrics.cacheMisses++; return undefined; }
    if (item.expires < Date.now()) {
      this.store.delete(key);
      metrics.cacheMisses++;
      return undefined;
    }
    metrics.cacheHits++;
    return item.value;
  }
  set(key, value) {
    this.store.set(key, { value, expires: Date.now() + this.ttl });
  }
  clear() {
    this.store.clear();
    this.invalidations++;
  }
  stats() {
    return {
      entries: this.store.size,
      ttlSeconds: this.ttl / 1000,
      hits: metrics.cacheHits,
      misses: metrics.cacheMisses,
      invalidations: this.invalidations,
      keys: [...this.store.keys()],
    };
  }
}

module.exports = new Cache(config.cacheTtlMs);
