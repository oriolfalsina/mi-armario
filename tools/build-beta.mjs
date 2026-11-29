// Genera dist/mi-armario-<versión>-beta-mac.zip para enviar a probadores.
// Copia el proyecto sin tus datos (data/), activa el aviso de prueba y añade el lanzador y el LEEME.
// Uso: node tools/build-beta.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { version } = JSON.parse(await fs.readFile(path.join(ROOT, 'package.json'), 'utf8'));
const DIST = path.join(ROOT, 'dist');
const STAGE = path.join(DIST, 'stage');
const APP = path.join(STAGE, 'Mi Armario');
const ZIP = path.join(DIST, `mi-armario-${version}-beta-mac.zip`);

// Lo que viaja en el paquete; data/ nunca.
const INCLUDE = ['server.js', 'package.json', 'LICENSE', 'core', 'ui', 'modules', 'mcp', 'tools/bin'];

for (const bin of ['cutout', 'qr']) {
  await fs.access(path.join(ROOT, 'tools', 'bin', bin)).catch(() => {
    throw new Error(`Falta tools/bin/${bin}: compílalo antes (ver README).`);
  });
}

await fs.rm(STAGE, { recursive: true, force: true });
await fs.mkdir(APP, { recursive: true });
for (const rel of INCLUDE) {
  await fs.cp(path.join(ROOT, rel), path.join(APP, rel), {
    recursive: true,
    filter: src => !path.basename(src).startsWith('.'),
  });
}

const config = path.join(APP, 'core', 'client', 'config.js');
const src = await fs.readFile(config, 'utf8');
if (!src.includes('export const BETA = false;')) throw new Error('No encuentro BETA en config.js');
await fs.writeFile(config, src.replace('export const BETA = false;', 'export const BETA = true;'));

for (const f of ['Abrir Mi Armario.command', 'LEEME-PRUEBA.txt']) {
  await fs.copyFile(path.join(ROOT, 'tools', 'beta', f), path.join(APP, f));
}
await fs.chmod(path.join(APP, 'Abrir Mi Armario.command'), 0o755);
for (const bin of ['cutout', 'qr']) await fs.chmod(path.join(APP, 'tools', 'bin', bin), 0o755);

// ditto conserva permisos y produce un zip que el Finder abre sin problemas.
await fs.rm(ZIP, { force: true });
execFileSync('ditto', ['-c', '-k', '--keepParent', '--norsrc', APP, ZIP]);
await fs.rm(STAGE, { recursive: true, force: true });

const { size } = await fs.stat(ZIP);
console.log(`Listo: ${path.relative(ROOT, ZIP)} (${(size / 1024 / 1024).toFixed(1)} MB)`);
