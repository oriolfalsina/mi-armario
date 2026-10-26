// Copia de seguridad: todo el armario (fichas, looks, perfil y fotos) en un único archivo JSON.
import fs from 'node:fs/promises';
import path from 'node:path';

export function register({ router, db, save, readBody, HttpError, DATA, IMAGES }) {
  router.get('/api/backup', async ({ res }) => {
    const images = {};
    for (const f of await fs.readdir(IMAGES)) images[f] = (await fs.readFile(path.join(IMAGES, f))).toString('base64');
    const name = `mi-armario-${new Date().toISOString().slice(0, 10)}.json`;
    res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Disposition': `attachment; filename="${name}"` });
    res.end(JSON.stringify({ app: 'mi-armario', version: 1, exportedAt: new Date().toISOString(), db, images }));
  });

  // Restaurar sustituye todo. Antes, lo actual se guarda en data/backups/<fecha>/ por si hay que volver atrás.
  router.post('/api/backup', async ({ req }) => {
    let data;
    try {
      data = JSON.parse((await readBody(req, 1024 * 1024 * 1024)).toString('utf8'));
    } catch {
      throw new HttpError(400, 'El archivo no es una copia válida');
    }
    if (data?.app !== 'mi-armario' || !Array.isArray(data.db?.items)) throw new HttpError(400, 'El archivo no es una copia de Mi Armario');

    const dir = path.join(DATA, 'backups', new Date().toISOString().replace(/[:.]/g, '-'));
    await fs.mkdir(path.join(dir, 'images'), { recursive: true });
    await fs.writeFile(path.join(dir, 'db.json'), JSON.stringify(db, null, 2));
    for (const f of await fs.readdir(IMAGES)) await fs.rename(path.join(IMAGES, f), path.join(dir, 'images', f));

    const images = Object.entries(data.images || {});
    for (const [name, b64] of images) await fs.writeFile(path.join(IMAGES, path.basename(name)), Buffer.from(b64, 'base64'));
    for (const k of Object.keys(db)) delete db[k];
    Object.assign(db, { items: [], looks: [], profile: {}, settings: { disabledModules: [] } }, data.db);
    await save();
    return { items: db.items.length, images: images.length, previous: path.relative(DATA, dir) };
  });
}
