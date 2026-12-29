// Takes made characters from the lab page and keeps them in art-src/made (this PC only). node scripts/creator-lab/receive.mjs
import http from 'node:http'; import fs from 'node:fs';
fs.mkdirSync('art-src/made', { recursive: true }); const from = 'http://localhost:5173';
http.createServer((q, r) => { r.setHeader('Access-Control-Allow-Origin', from); if (q.method === 'OPTIONS') return r.end(); const n = q.url.slice(1); if (q.method !== 'POST' || q.headers.origin !== from || !/^[a-z0-9-]+\.(vrm|jpg)$/.test(n)) { r.statusCode = 400; return r.end(); } q.pipe(fs.createWriteStream('art-src/made/' + n)).on('finish', () => r.end('ok')); }).listen(5199, '127.0.0.1');
