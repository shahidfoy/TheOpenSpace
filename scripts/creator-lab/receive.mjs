// Takes made characters from the lab page and keeps them in art-src/made (this PC only). node scripts/creator-lab/receive.mjs
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve('art-src/made') + path.sep, from = 'http://localhost:5173'; fs.mkdirSync(root, { recursive: true });
http.createServer((q, r) => {
  const no = () => { r.statusCode = 400; r.end(); }; r.setHeader('Access-Control-Allow-Origin', from); if (q.method === 'OPTIONS') return r.end();
  const n = q.url.slice(1); if (q.method !== 'POST' || q.headers.origin !== from || !/^[a-z0-9-]+\.(vrm|jpg)$/.test(n)) return no();
  const file = path.resolve(root, n); if (!file.startsWith(root)) return no(); // (nowhere but in its own folder)
  q.pipe(fs.createWriteStream(file)).on('finish', () => r.end('ok'));
}).listen(5199, '127.0.0.1');
