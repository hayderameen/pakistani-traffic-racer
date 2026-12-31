// Serves the finished game (npm run build) and the co-op sessions together, on one address.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachOnline } from './online.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.glb': 'model/gltf-binary', '.md': 'text/plain; charset=utf-8',
};
// Their licence does not allow handing these files out (see README). The game shows stand-ins without them
const PRIVATE = /^\/models\/cars\/(audiA6|audiA6-far|bike-far)\.glb$/i;

export function startServer(port, dist = fileURLToPath(new URL('../dist', import.meta.url))) {
  const http = createServer((request, response) => {
    const stop = (code, text) => response.writeHead(code, { 'Content-Type': 'text/plain' }).end(text);
    if (request.method !== 'GET' && request.method !== 'HEAD') return stop(405, 'Only reading is possible');
    let path;
    try { path = decodeURIComponent(new URL(request.url ?? '/', 'http://x').pathname); } catch { return stop(400, 'Bad address'); }
    if (path === '/health') return stop(200, 'ok');
    const file = normalize(join(dist, path.endsWith('/') ? `${path}index.html` : path));
    const inside = !path.includes('\0') && file.startsWith(dist + sep) && !PRIVATE.test(file.slice(dist.length).replaceAll(sep, '/'));
    if (!inside || !existsSync(file) || !statSync(file).isFile()) {
      return stop(404, existsSync(join(dist, 'index.html')) ? 'Not found' : 'The game is not built yet. Run: npm run build');
    }
    response.writeHead(200, {
      'Content-Type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': statSync(file).size,
      // Built scripts have a new name whenever they change; everything else is checked now and then
      'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : file.endsWith('.html') ? 'no-cache' : 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    });
    if (request.method === 'HEAD') return response.end();
    createReadStream(file).on('error', () => response.destroy()).pipe(response);
  });
  const online = attachOnline(http, true);
  return new Promise((done, fail) => http.once('error', fail).listen(port, () => done({ http, online, port: http.address().port })));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { port } = await startServer(Number(process.env.PORT ?? 8080));
  console.log(`Pakistan Traffic Racer is running at http://localhost:${port}`);
}
