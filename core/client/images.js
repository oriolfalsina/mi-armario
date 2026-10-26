// Herramientas de foto: reducir, recortar bordes vacíos, quitar fondo liso, limpiar restos y convertir HEIC.
import { toast } from './dom.js';

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// Recorta los bordes totalmente transparentes para que la prenda ocupe todo su recuadro.
export function trimTransparent(canvas) {
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  const px = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (px[(y * w + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return canvas;
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 1;
  out.height = y1 - y0 + 1;
  out.getContext('2d').drawImage(canvas, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

// Reduce la foto antes de guardarla. PNG/WebP conservan la transparencia (prendas ya recortadas); el resto pasa a JPEG.
export function resizeImage(file, max = 1200) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      const transparent = /png|webp/.test(file.type);
      resolve(transparent ? trimTransparent(c).toDataURL('image/png') : c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

const isHeic = file => /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name || '');

// Prepara una foto elegida o pegada: convierte HEIC (en el servidor, con sips) y la reduce.
export async function prepareFile(file) {
  if (isHeic(file)) {
    toast('Convirtiendo foto HEIC a JPG…');
    const r = await fetch('/api/convert', { method: 'POST', body: file });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'No se pudo convertir la foto HEIC');
    file = new File([await r.blob()], file.name.replace(/\.hei[cf]$/i, '.jpg'), { type: 'image/jpeg' });
  }
  return { dataUrl: await resizeImage(file), name: file.name };
}

// Quita el fondo por "relleno" desde los bordes: funciona bien con fotos sobre un fondo liso.
export async function removeBackground(src, tolerance = 42) {
  const img = await loadImage(src);
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, c.width, c.height);
  const px = data.data;
  const w = c.width, h = c.height;
  const seen = new Uint8Array(w * h);
  const stack = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  // Color de referencia: media de las esquinas.
  const corners = [0, w - 1, (h - 1) * w, h * w - 1];
  const ref = [0, 1, 2].map(k => corners.reduce((s, p) => s + px[p * 4 + k], 0) / 4);
  const near = p => Math.abs(px[p * 4] - ref[0]) + Math.abs(px[p * 4 + 1] - ref[1]) + Math.abs(px[p * 4 + 2] - ref[2]) < tolerance * 3;
  while (stack.length) {
    const p = stack.pop();
    if (seen[p] || !near(p)) continue;
    seen[p] = 1;
    px[p * 4 + 3] = 0;
    const x = p % w;
    if (x > 0) stack.push(p - 1);
    if (x < w - 1) stack.push(p + 1);
    if (p >= w) stack.push(p - w);
    if (p < w * (h - 1)) stack.push(p + w);
  }
  ctx.putImageData(data, 0, 0);
  return trimTransparent(c).toDataURL('image/png');
}

// Borra las manchas opacas sueltas que deja un recorte (motas, trozos del fondo...).
// Conserva la pieza más grande y las que miden al menos un 15% de ella (p. ej. el otro zapato del par).
export async function cleanSpecks(src, keepRatio = 0.15) {
  const img = await loadImage(src);
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, c.width, c.height);
  const px = data.data;
  const w = c.width, n = w * c.height;
  if (!px.some((v, i) => i % 4 === 3 && v < 200)) return null;
  const solid = p => px[p * 4 + 3] > 30;
  const label = new Int32Array(n).fill(-1);
  const sizes = [];
  for (let p = 0; p < n; p++) {
    if (label[p] !== -1 || !solid(p)) continue;
    const id = sizes.length;
    let size = 0;
    const stack = [p];
    label[p] = id;
    while (stack.length) {
      const q = stack.pop();
      size++;
      const x = q % w;
      for (const m of [x > 0 ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w]) {
        if (m >= 0 && m < n && label[m] === -1 && solid(m)) { label[m] = id; stack.push(m); }
      }
    }
    sizes.push(size);
  }
  const keep = Math.max(...sizes) * keepRatio;
  let removed = 0;
  sizes.forEach(s => { if (s < keep) removed++; });
  if (!removed) return { removed: 0 };
  for (let p = 0; p < n; p++) {
    if (label[p] !== -1 && sizes[label[p]] < keep) px[p * 4 + 3] = 0;
  }
  ctx.putImageData(data, 0, 0);
  return { removed, dataUrl: trimTransparent(c).toDataURL('image/png') };
}
