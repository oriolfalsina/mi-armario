// Servidor de Mi Armario: núcleo + módulos. Sin dependencias externas.
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { ROOT, DATA, IMAGES, db, save, newId } from './db.js';
import { createRouter, send, readBody, readJson, serveFile, HttpError } from './http.js';
import { saveImage, deleteImage, heicToJpeg, cutout, cutoutAvailable, qrCode } from './images.js';
import { events } from './events.js';
import { listModules, loadServerModules } from './modules.js';

const PORT = Number(process.env.PORT || 4321);

// Con ARMARIO_OPEN=1 (lo ponen los lanzadores) se abre el navegador al arrancar.
function openBrowser(url) {
  if (!process.env.ARMARIO_OPEN) return;
  const [cmd, args] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  spawn(cmd, args, { stdio: 'ignore', detached: true }).unref();
}

// Acceso desde el móvil: con «lan» activado se escucha en toda la red local (tu wifi); si no, solo en este ordenador.
const hostFor = () => (db.settings.lan ? '0.0.0.0' : '127.0.0.1');

function networkInfo() {
  const name = os.hostname().replace(/\.local$/, '') + '.local';
  const ips = Object.values(os.networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => a.address);
  return { lan: !!db.settings.lan, urls: db.settings.lan ? [`http://${name}:${PORT}`, ...ips.map(ip => `http://${ip}:${PORT}`)] : [] };
}

// Carpetas que el navegador puede pedir. La parte de servidor de los módulos nunca se sirve.
const STATIC = ['/core/client/', '/ui/', '/modules/'];

export async function start() {
  const router = createRouter();

  router.get('/api/state', () => db);
  router.get('/api/about', async () => {
    const { version, author, license } = JSON.parse(await fs.readFile(path.join(ROOT, 'package.json'), 'utf8'));
    return { version, author, license };
  });
  router.get('/api/modules', () => listModules());
  router.put('/api/modules/:id', async ({ req, params }) => {
    const { enabled } = await readJson(req);
    const list = db.settings.disabledModules.filter(id => id !== params.id);
    db.settings.disabledModules = enabled ? list : [...list, params.id];
    await save();
    return listModules();
  });
  // Aspecto de la app: «ambiente» (oscuro, con dock) o «clasico».
  router.put('/api/settings', async ({ req }) => {
    const { theme } = await readJson(req);
    if (['ambiente', 'clasico'].includes(theme)) db.settings.theme = theme;
    await save();
    return db.settings;
  });
  router.put('/api/profile', async ({ req }) => {
    Object.assign(db.profile, await readJson(req));
    await save();
    return db.profile;
  });
  router.get('/api/cutout', () => ({ available: cutoutAvailable() }));
  router.post('/api/cutout', async ({ req, res }) => {
    const png = await cutout(await readBody(req));
    res.writeHead(200, { 'Content-Type': 'image/png' });
    res.end(png);
  });
  router.post('/api/convert', async ({ req, res }) => {
    try {
      const jpg = await heicToJpeg(await readBody(req));
      res.writeHead(200, { 'Content-Type': 'image/jpeg' });
      res.end(jpg);
    } catch (e) {
      throw new HttpError(415, e.status ? e.message : 'No se pudo convertir la foto');
    }
  });

  let server;
  router.get('/api/network', () => networkInfo());
  // QR de una de las direcciones de red (solo de esas, para no generar QR de cualquier cosa).
  router.get('/api/network/qr/:index', async ({ res, params }) => {
    const url = networkInfo().urls[Number(params.index)];
    if (!url) throw new HttpError(404, 'El acceso desde el móvil está desactivado');
    const png = await qrCode(url);
    res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
    res.end(png);
  });
  router.put('/api/network', async ({ req }) => {
    db.settings.lan = !!(await readJson(req)).lan;
    await save();
    // Se vuelve a escuchar en la nueva dirección justo después de responder.
    setTimeout(() => { server.close(() => listen()); server.closeAllConnections(); }, 300);
    return networkInfo();
  });

  await loadServerModules({ router, db, save, newId, readJson, readBody, saveImage, deleteImage, events, HttpError, DATA, IMAGES });

  server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname.startsWith('/api/')) {
        if (!(await router.handle(req, res, url))) send(res, 404, { error: 'Ruta no encontrada' });
        return;
      }
      if (url.pathname.startsWith('/images/')) return await serveFile(res, path.join(IMAGES, path.basename(url.pathname)));
      if (url.pathname === '/') return await serveFile(res, path.join(ROOT, 'core/client/index.html'));
      if (url.pathname === '/favicon.ico') return await serveFile(res, path.join(ROOT, 'ui/logo.svg'));
      const rel = path.posix.normalize(url.pathname);
      if (STATIC.some(p => rel.startsWith(p)) && path.basename(rel) !== 'server.js') return await serveFile(res, path.join(ROOT, rel));
      res.writeHead(404);
      res.end('No encontrado');
    } catch (e) {
      if (!res.headersSent) send(res, e.status || 500, { error: e.message });
    }
  }).on('error', e => {
    if (e.code !== 'EADDRINUSE') throw e;
    console.log(`Mi Armario ya está en marcha: abre http://localhost:${PORT}`);
    openBrowser(`http://localhost:${PORT}`);
    setTimeout(() => process.exit(0), 500);
  });
  const listen = () => server.listen(PORT, hostFor(), () => {
    console.log(`Mi Armario en http://localhost:${PORT}`);
    for (const url of networkInfo().urls) console.log(`  desde el móvil: ${url}`);
    if (!listen.opened) { listen.opened = true; openBrowser(`http://localhost:${PORT}`); }
  });
  listen();
}
