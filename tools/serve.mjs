// A small web server for trying the app and for tests.
//   node tools/serve.mjs [--port 8000]      serves dist/ at http://localhost:8000/gigzilla/
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', png: 'image/png', xlsx: 'application/octet-stream' };

// mounts: { '/gigzilla/': folder, ... }. Change them while it runs to pretend a new version was published.
export function serve(mounts, port = 0) {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname), at = Object.keys(mounts).find(m => url.startsWith(m));
    const file = at && path.join(mounts[at], url.slice(at.length) || 'index.html');
    if (!file || !path.resolve(file).startsWith(path.resolve(mounts[at])) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'content-type': TYPES[file.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(resolve => server.listen(port, '127.0.0.1', () => resolve({ server, origin: `http://localhost:${server.address().port}`, close: () => { server.closeAllConnections(); return new Promise(r => server.close(r)); } })));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--port'), { origin } = await serve({ '/gigzilla/': fileURLToPath(new URL('../dist/', import.meta.url)) }, i > 0 ? +process.argv[i + 1] : 8000);
  console.log(`Open ${origin}/gigzilla/ (Ctrl+C to stop)`);
}
