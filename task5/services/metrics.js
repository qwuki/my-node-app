const metrics = { queries: 0, errors: 0, totalTime: 0, cacheHits: 0, cacheMisses: 0 };

function snapshot() {
  const lookups = metrics.cacheHits + metrics.cacheMisses;
  return {
    queries: metrics.queries,
    avgTime: metrics.queries ? Number((metrics.totalTime / metrics.queries).toFixed(2)) : 0,
    errors: metrics.errors,
    cacheHitRate: lookups ? Number((metrics.cacheHits / lookups).toFixed(2)) : 0,
  };
}

module.exports = { metrics, snapshot };
