// server.js
// Запуск: node server.js  →  http://localhost:3000

const http = require('http');
const fs   = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const RUTUBE = 'https://rutube.ru';
const PUBLIC_DIR = path.join(__dirname, 'public');

/* Что разрешаем проксировать */
const ALLOWED = [
  /^\/api\/video\/popular\/?$/,
  /^\/api\/video\/category\/[a-z0-9_-]+\/?$/,
  /^\/api\/search\/video\/?$/,
  /^\/api\/video\/[a-f0-9]{32}\/?$/,
  /^\/api\/video\/[a-f0-9]{32}\/thumbnail\/?$/,
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js':   'application/javascript; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg':  'image/svg+xml',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.ico':  'image/x-icon',
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${PORT}`);

    /* ── API-прокси к Rutube ── */
    if (url.pathname.startsWith('/api/')) {
      const ok = ALLOWED.some(rx => rx.test(url.pathname));
      if (!ok) return json(res, 403, { error: 'forbidden', path: url.pathname });

      const target = RUTUBE + url.pathname + url.search;
      try {
        const r = await fetch(target, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
            'Accept': 'application/json, text/plain, */*',
            'Accept-Language': 'ru-RU,ru;q=0.9',
            'Referer': 'https://rutube.ru/',
            'Origin': 'https://rutube.ru',
          },
        });

        /* thumbnail — отдаём как картинку */
        if (url.pathname.endsWith('/thumbnail/')) {
          const buf = Buffer.from(await r.arrayBuffer());
          res.writeHead(r.status, {
            'Content-Type': r.headers.get('content-type') || 'image/jpeg',
            'Cache-Control': 'public, max-age=3600',
            'Access-Control-Allow-Origin': '*',
          });
          return res.end(buf);
        }

        const body = await r.text();
        res.writeHead(r.status, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=300',
          'Access-Control-Allow-Origin': '*',
        });
        return res.end(body);
      } catch (e) {
        return json(res, 502, { error: 'upstream failed', detail: String(e) });
      }
    }

    /* ── Статика ── */
    const p = url.pathname === '/' ? '/index.html' : url.pathname;
    const file = path.join(PUBLIC_DIR, p);

    if (!file.startsWith(PUBLIC_DIR)) return json(res, 403, { error: 'forbidden' });

    if (fs.existsSync(file) && fs.statSync(file).isFile()) {
      const ext = path.extname(file).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      return fs.createReadStream(file).pipe(res);
    }

    /* SPA-fallback */
    const indexFile = path.join(PUBLIC_DIR, 'index.html');
    if (fs.existsSync(indexFile)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return fs.createReadStream(indexFile).pipe(res);
    }

    json(res, 404, { error: 'not found' });
  } catch (e) {
    console.error(e);
    json(res, 500, { error: String(e) });
  }
});

function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

server.listen(PORT, () => {
  console.log(`\n  Димастуб запущен:  http://localhost:${PORT}\n`);
});