import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'out');
const host = '127.0.0.1';
const port = Number(process.env.PORT ?? 3000);

const TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8',
};

function isInside(candidate) {
  const resolved = path.normalize(candidate);
  return resolved === root || resolved.startsWith(root + path.sep);
}

function resolveFile(urlPath) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(urlPath, 'http://127.0.0.1').pathname);
  } catch {
    return { error: 400 };
  }
  const base = path.normalize(path.join(root, pathname));
  if (!isInside(base)) return { error: 403 };
  const options = [base];
  if (!path.extname(base)) {
    options.push(`${base}.html`, path.join(base, 'index.html'));
  }
  for (const file of options) {
    if (!isInside(file) || !existsSync(file)) continue;
    if (statSync(file).isFile()) return { file };
  }
  const notFound = path.join(root, '404.html');
  if (existsSync(notFound)) return { file: notFound, status: 404 };
  return { error: 404 };
}

const server = createServer((req, res) => {
  if (!req.url || (req.method !== 'GET' && req.method !== 'HEAD')) {
    res.writeHead(405);
    res.end();
    return;
  }
  const found = resolveFile(req.url);
  if (!found.file) {
    res.writeHead(found.error ?? 404);
    res.end();
    return;
  }
  // Share cards are PNG files without an extension. public/_headers sets the
  // same type on Cloudflare Pages.
  const shareCard = /^(opengraph|twitter)-image$/.test(path.basename(found.file));
  const type = shareCard ? 'image/png' : (TYPES[path.extname(found.file)] ?? 'application/octet-stream');
  res.writeHead(found.status ?? 200, { 'Content-Type': type });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = createReadStream(found.file);
  stream.on('error', () => {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
  stream.pipe(res);
});

server.listen(port, host, () => {
  console.log(`Serving ${root} at http://${host}:${port}`);
});
