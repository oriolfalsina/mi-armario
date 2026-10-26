// Descubre los módulos (modules/<id>/module.json) y carga la parte de servidor de los que la tienen.
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, db } from './db.js';

export const MODULES_DIR = path.join(ROOT, 'modules');

export async function listModules() {
  const dirs = await fs.readdir(MODULES_DIR, { withFileTypes: true });
  const list = [];
  for (const d of dirs.filter(d => d.isDirectory())) {
    try {
      const manifest = JSON.parse(await fs.readFile(path.join(MODULES_DIR, d.name, 'module.json'), 'utf8'));
      list.push({ ...manifest, id: d.name, enabled: manifest.core || !db.settings.disabledModules.includes(d.name) });
    } catch {
      console.warn(`Módulo ignorado (sin module.json válido): ${d.name}`);
    }
  }
  return list.sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
}

// La parte de servidor se carga siempre (aunque el módulo esté desactivado) para no dejar datos huérfanos.
export async function loadServerModules(ctx) {
  for (const m of await listModules()) {
    if (!m.server) continue;
    const mod = await import(pathToFileURL(path.join(MODULES_DIR, m.id, m.server)).href);
    await mod.register(ctx);
  }
}
