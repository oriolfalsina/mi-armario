// Utilidades HTTP y un enrutador mínimo: router.get('/api/items/:id', ({ params, req, res }) => datos).
import fs from 'node:fs/promises';
import path from 'node:path';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};

export function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export async function readBody(req, limit = 25 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new HttpError(413, 'Petición demasiado grande');
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

export async function readJson(req) {
  const buf = await readBody(req);
  return buf.length ? JSON.parse(buf.toString('utf8')) : {};
}

export async function serveFile(res, file) {
  try {
    const data = await fs.readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('No encontrado');
  }
}

// Lo que devuelve un handler se envía como JSON (200); para otro estado, lanzar HttpError o responder a mano.
export function createRouter() {
  const routes = [];
  const add = method => (pattern, handler) => routes.push({ method, parts: pattern.split('/').filter(Boolean), handler });
  async function handle(req, res, url) {
    const parts = url.pathname.split('/').filter(Boolean);
    for (const r of routes) {
      if (r.method !== req.method || r.parts.length !== parts.length) continue;
      const params = {};
      const ok = r.parts.every((p, i) => (p.startsWith(':') ? ((params[p.slice(1)] = decodeURIComponent(parts[i])), true) : p === parts[i]));
      if (!ok) continue;
      const out = await r.handler({ req, res, params, url });
      if (!res.headersSent) send(res, 200, out ?? { ok: true });
      return true;
    }
    return false;
  }
  return { get: add('GET'), post: add('POST'), put: add('PUT'), delete: add('DELETE'), handle };
}
