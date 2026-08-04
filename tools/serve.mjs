/**
 * Static dev server with HTTP Range support.
 *
 * `python -m http.server` answers every request with 200 and the whole body — it
 * does not implement Range. A scrubbed video depends on byte-range requests to
 * seek, so on that server the film can only move inside whatever Chrome has
 * already buffered and the scrub stalls or dies outright. That was the
 * "background doesn't work on localhost" bug.
 *
 *   node tools/serve.mjs [port]
 */
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';

const ROOT = resolve(process.argv[2] && !/^\d+$/.test(process.argv[2]) ? process.argv[2] : '.');
const PORT = Number(process.argv.find((a) => /^\d+$/.test(a))) || 4173;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.m4v': 'video/mp4',
  '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.ico': 'image/x-icon',
};

createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  } catch {
    res.writeHead(400).end('Bad request');
    return;
  }

  // Resolve inside ROOT only — normalize first so ../ cannot climb out.
  const rel = normalize(pathname).replace(/^([/\\])+/, '');
  let file = join(ROOT, rel);
  if (!file.startsWith(ROOT)) { res.writeHead(403).end('Forbidden'); return; }

  let stat;
  try {
    stat = statSync(file);
    if (stat.isDirectory()) { file = join(file, 'index.html'); stat = statSync(file); }
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' }).end('404');
    return;
  }

  const type = TYPES[extname(file).toLowerCase()] || 'application/octet-stream';
  const total = stat.size;
  const range = req.headers.range;

  // Media is the whole point of this server existing; keep it uncached during dev
  // so a re-encode is picked up without a hard reload.
  const base = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };

  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!m) {
      res.writeHead(416, { ...base, 'Content-Range': `bytes */${total}` }).end();
      return;
    }
    // An open-ended suffix range ("bytes=-500") counts back from the end.
    let start = m[1] === '' ? total - Number(m[2]) : Number(m[1]);
    let end = m[1] === '' ? total - 1 : (m[2] === '' ? total - 1 : Number(m[2]));
    start = Math.max(0, start);
    end = Math.min(total - 1, end);

    if (Number.isNaN(start) || Number.isNaN(end) || start > end) {
      res.writeHead(416, { ...base, 'Content-Range': `bytes */${total}` }).end();
      return;
    }

    res.writeHead(206, {
      ...base,
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Content-Length': end - start + 1,
    });
    if (req.method === 'HEAD') { res.end(); return; }
    createReadStream(file, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, { ...base, 'Content-Length': total });
  if (req.method === 'HEAD') { res.end(); return; }
  createReadStream(file).pipe(res);
}).listen(PORT, () => {
  console.log(`serving ${ROOT} on http://localhost:${PORT}  (Range: enabled)`);
});
