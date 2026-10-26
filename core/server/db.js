// Base de datos: un JSON en data/db.json. Todo local, nada sale del ordenador.
import fs from 'node:fs/promises';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const DATA = path.join(ROOT, 'data');
export const IMAGES = path.join(DATA, 'images');
const DB_FILE = path.join(DATA, 'db.json');

mkdirSync(IMAGES, { recursive: true });

const emptyDb = () => ({
  items: [],
  looks: [],
  profile: { style: 'neutro', bodyShape: null, measurements: null },
  settings: { disabledModules: [] },
});

export const db = emptyDb();
if (existsSync(DB_FILE)) Object.assign(db, JSON.parse(await fs.readFile(DB_FILE, 'utf8')));
db.settings ||= { disabledModules: [] };

let saving = Promise.resolve();
export function save() {
  const snapshot = JSON.stringify(db, null, 2);
  saving = saving.then(async () => {
    await fs.writeFile(DB_FILE + '.tmp', snapshot);
    await fs.rename(DB_FILE + '.tmp', DB_FILE);
  });
  return saving;
}

export const newId = () => crypto.randomUUID().slice(0, 8);
