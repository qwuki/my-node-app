// Метрики приложения в формате Prometheus.
const state = {
  http: new Map(), // key: method|path|status -> count
  db: { queries: 0, errors: 0, totalMs: 0 },
  startedAt: Date.now(),
};

const key = (method, path, status) => `${method}|${path}|${status}`;

function recordHttp(method, path, status, ms) {
  const k = key(method, path, status);
  state.http.set(k, (state.http.get(k) || 0) + 1);
  state.lastMs = ms;
}

function recordDb(ms, ok) {
  state.db.queries++;
  state.db.totalMs += ms;
  if (!ok) state.db.errors++;
}

function snapshot() {
  return {
    uptimeSec: Math.round((Date.now() - state.startedAt) / 1000),
    db: { queries: state.db.queries, errors: state.db.errors, avgMs: state.db.queries ? +(state.db.totalMs / state.db.queries).toFixed(2) : 0 },
    http: [...state.http.entries()].map(([k, count]) => {
      const [method, path, status] = k.split('|');
      return { method, path, status: Number(status), count };
    }),
  };
}

function prometheus() {
  const lines = [
    '# HELP http_requests_total Total HTTP requests',
    '# TYPE http_requests_total counter',
  ];
  for (const [k, count] of state.http) {
    const [method, path, status] = k.split('|');
    lines.push(`http_requests_total{method="${method}",path="${path}",status="${status}"} ${count}`);
  }
  lines.push('# HELP db_queries_total Total DB queries', '# TYPE db_queries_total counter', `db_queries_total ${state.db.queries}`);
  lines.push('# HELP db_errors_total Total DB errors', '# TYPE db_errors_total counter', `db_errors_total ${state.db.errors}`);
  lines.push('# HELP process_uptime_seconds Uptime', '# TYPE process_uptime_seconds gauge', `process_uptime_seconds ${Math.round((Date.now() - state.startedAt) / 1000)}`);
  return lines.join('\n') + '\n';
}

module.exports = { recordHttp, recordDb, snapshot, prometheus };
