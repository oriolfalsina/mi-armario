// Fotos de las prendas: se guardan en data/images. Las recortadas llegan como PNG (con transparencia).
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, statSync } from 'node:fs';
import { ROOT, DATA, IMAGES } from './db.js';

const execFileP = promisify(execFile);
const stripDataUrl = dataUrl => String(dataUrl || '').replace(/^data:image\/\w+;base64,/, '');

export async function saveImage(dataUrl) {
  const ext = String(dataUrl).startsWith('data:image/png') ? '.png' : '.jpg';
  const name = crypto.randomUUID() + ext;
  await fs.writeFile(path.join(IMAGES, name), Buffer.from(stripDataUrl(dataUrl), 'base64'));
  return name;
}

export async function deleteImage(name) {
  if (name) await fs.rm(path.join(IMAGES, path.basename(name)), { force: true });
}

// Fotos HEIC del iPhone: el navegador no las abre, así que las pasa a JPG la herramienta sips de macOS.
export async function heicToJpeg(buf) {
  if (process.platform !== 'darwin') {
    throw Object.assign(new Error('Las fotos HEIC solo se pueden convertir en macOS. Expórtala como JPG desde el móvil o tu galería.'), { status: 415 });
  }
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'armario-'));
  const src = path.join(tmp, 'in.heic');
  const out = path.join(tmp, 'out.jpg');
  try {
    await fs.writeFile(src, buf);
    await execFileP('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '85', '-Z', '1600', src, '--out', out]);
    return await fs.readFile(out);
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}

// ---------- Herramientas de macOS (tools/*.swift) ----------
// Recorte con Vision (el mismo motor que «Copiar sujeto») y códigos QR con Core Image.
// Si el paquete trae la herramienta ya compilada (tools/bin/, universal Intel + Apple) se usa esa; si no, se compila
// la primera vez (necesita las Command Line Tools de Xcode) y se guarda en data/.bin/.
const building = {};

async function swiftTool(name, what) {
  if (process.platform !== 'darwin') throw Object.assign(new Error(`${what} solo funciona en macOS.`), { status: 501 });
  const prebuilt = path.join(ROOT, 'tools', 'bin', name);
  if (existsSync(prebuilt)) return prebuilt;
  const src = path.join(ROOT, 'tools', name + '.swift');
  const bin = path.join(DATA, '.bin', name);
  if (existsSync(bin) && statSync(bin).mtimeMs >= statSync(src).mtimeMs) return bin;
  building[name] ||= (async () => {
    await fs.mkdir(path.dirname(bin), { recursive: true });
    await execFileP('swiftc', ['-O', src, '-o', bin], { timeout: 180000 });
  })().finally(() => { delete building[name]; });
  try {
    await building[name];
  } catch {
    throw Object.assign(new Error(`No se pudo preparar: ${what}. Instala las herramientas de Xcode con «xcode-select --install».`), { status: 501 });
  }
  return bin;
}

// Vision recorta sujetos desde macOS 14 (Darwin 23).
export const cutoutAvailable = () => process.platform === 'darwin' && Number(os.release().split('.')[0]) >= 23;

export async function cutout(buf) {
  const bin = await swiftTool('cutout', 'El recorte automático');
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'armario-'));
  const src = path.join(tmp, 'in.img');
  const out = path.join(tmp, 'out.png');
  try {
    await fs.writeFile(src, buf);
    const { stdout } = await execFileP(bin, [src, out, '0'], { timeout: 60000 }).catch(e => ({ stdout: e.stdout || '' }));
    if (!existsSync(out)) throw Object.assign(new Error(/ninguna/.test(stdout) ? 'No se ha encontrado ninguna prenda en la foto.' : 'No se pudo recortar la foto.'), { status: 422 });
    return await fs.readFile(out);
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}

// Código QR (PNG) para abrir una dirección desde el móvil.
export async function qrCode(text) {
  const bin = await swiftTool('qr', 'El código QR');
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'armario-'));
  const out = path.join(tmp, 'qr.png');
  try {
    await execFileP(bin, [text, out], { timeout: 20000 });
    return await fs.readFile(out);
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}
