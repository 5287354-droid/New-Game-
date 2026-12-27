// 開発用の静的サーバー: node kingyo/tools/serve.mjs [port]
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.webp': 'image/webp' };
const port = +(process.argv[2] || 8123);
http.createServer(async (q, r) => {
  let p = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html';
  if (!p.startsWith(root)) { r.writeHead(403); return r.end(); }
  try { const b = await readFile(p); r.writeHead(200, { 'content-type': T[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(b); }
  catch { r.writeHead(404); r.end('404'); }
}).listen(port, () => console.log('http://localhost:' + port));
