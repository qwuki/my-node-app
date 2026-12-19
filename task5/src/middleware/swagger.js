// Swagger UI без CDN: отдаём статические файлы из пакета swagger-ui-dist.
const fs = require('fs');
const path = require('path');

const DIST = (() => {
  try { return path.dirname(require.resolve('swagger-ui-dist/package.json')); }
  catch { return path.join(process.cwd(), 'node_modules', 'swagger-ui-dist'); }
})();

const HTML = `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <title>Swagger UI · ЛР24</title>
  <link rel="stylesheet" href="/api-docs-assets/swagger-ui.css">
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="/api-docs-assets/swagger-ui-bundle.js"></script>
  <script src="/api-docs-assets/swagger-ui-standalone-preset.js"></script>
  <script>
    window.onload = () => {
      window.ui = SwaggerUIBundle({
        url: '/api-docs.json',
        dom_id: '#swagger-ui',
        presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
        layout: 'StandaloneLayout',
      });
    };
  </script>
</body>
</html>`;

module.exports = async (ctx, next) => {
  if (ctx.path === '/api-docs' || ctx.path === '/api-docs/') {
    // Swagger UI использует inline-скрипт инициации, поэтому для этой страницы CSP мягче
    ctx.set('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:");
    ctx.type = 'html';
    ctx.body = HTML;
    return;
  }
  if (ctx.path.startsWith('/api-docs-assets/')) {
    const name = path.basename(ctx.path); // защита от path traversal
    const file = path.join(DIST, name);
    if (!fs.existsSync(file)) { ctx.status = 404; return; }
    ctx.type = path.extname(name);
    ctx.body = fs.createReadStream(file);
    return;
  }
  await next();
};
