// Метрики обращений к БД.
const state = { queries: 0, errors: 0, totalTime: 0, startedAt: Date.now() };

function record(ms, ok) {
  state.queries++;
  state.totalTime += ms;
  if (!ok) state.errors++;
}

function snapshot(cacheStats = { hits: 0, misses: 0 }) {
  const lookups = cacheStats.hits + cacheStats.misses;
  return {
    queries: state.queries,
    avgTime: Number((state.queries ? state.totalTime / state.queries : 0).toFixed(2)),
    errors: state.errors,
    cacheHitRate: Number((lookups ? cacheStats.hits / lookups : 0).toFixed(2)),
    uptimeSec: Math.round((Date.now() - state.startedAt) / 1000),
  };
}

module.exports = { record, snapshot };
