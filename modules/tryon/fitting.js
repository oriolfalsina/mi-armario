// Ajuste de prendas al maniquí: puntos de ajuste, propuesta automática, destino en el cuerpo y deformación.
// No dibuja nada: calcula. Necesita el cuerpo actual (setBody) que ofrece el módulo «body».
import { GROUP } from '/core/client/catalog.js';

export const VB_W = 400, VB_H = 800, CX = 200;
export const MESH_COLS = [0, 0.5, 1];
export const MESH_ROWS = [0, 1 / 3, 2 / 3, 1]; // cintura · cadera · rodillas · bajos (o equivalentes en cada prenda)

let body = null;
export const setBody = b => { body = b; };

// Posición inicial de cada prenda según su tipo: x = centro, y = borde superior, w = ancho.
export function defaultPlacement(item) {
  const { shoulder, hip, waist, ankle } = body.lm;
  const s = body.halfWidthAt(shoulder), h = body.halfWidthAt(hip);
  const g = GROUP[item.category];
  if (g === 'top') return { x: CX, y: shoulder - 14, w: s * 2 + 30 };
  if (g === 'mid') return { x: CX, y: shoulder - 16, w: s * 2 + 42 };
  if (g === 'outer') return { x: CX, y: shoulder - 20, w: s * 2 + 56 };
  if (g === 'onepiece') return { x: CX, y: shoulder - 14, w: Math.max(s, h) * 2 + 30 };
  if (g === 'bottom') return { x: CX, y: waist, w: h * 2 + 24 };
  if (g === 'shoes') return { x: CX, y: ankle - 6, w: body.halfWidthAt(ankle) * 2 + 60 };
  return { x: CX + h + 40, y: hip, w: 70 };
}

// ---------- Puntos de ajuste de cada prenda ----------
// Se marcan una vez sobre la foto (coordenadas 0-1, izquierda/derecha tal como se ve la foto)
// y dicen qué parte de la prenda va a cada sitio del cuerpo.
export const ANCHOR_SETS = {
  pants: [['wl', 'Cintura · lado izquierdo'], ['wr', 'Cintura · lado derecho'], ['c', 'Entrepierna'],
    ['lko', 'Rodilla izquierda · borde de fuera'], ['lki', 'Rodilla izquierda · borde de dentro'],
    ['rki', 'Rodilla derecha · borde de dentro'], ['rko', 'Rodilla derecha · borde de fuera'],
    ['lo', 'Bajo izquierdo · borde de fuera'], ['li', 'Bajo izquierdo · borde de dentro'],
    ['ri', 'Bajo derecho · borde de dentro'], ['ro', 'Bajo derecho · borde de fuera']],
  skirt: [['wl', 'Cintura · lado izquierdo'], ['wr', 'Cintura · lado derecho'], ['hl', 'Bajo · lado izquierdo'], ['hr', 'Bajo · lado derecho']],
  top: [['sl', 'Hombro izquierdo (costura)'], ['sr', 'Hombro derecho (costura)'], ['al', 'Axila izquierda'], ['ar', 'Axila derecha'],
    ['hl', 'Bajo · lado izquierdo'], ['hr', 'Bajo · lado derecho']],
};
// Líneas que se dibujan entre puntos en el editor, para ver la forma de un vistazo.
export const ANCHOR_LINES = {
  pants: [['wl', 'wr'], ['wl', 'lko'], ['lko', 'lo'], ['wr', 'rko'], ['rko', 'ro'], ['c', 'lki'], ['lki', 'li'], ['c', 'rki'], ['rki', 'ri'],
    ['lko', 'lki'], ['rki', 'rko'], ['lo', 'li'], ['ri', 'ro']],
  skirt: [['wl', 'wr'], ['wl', 'hl'], ['wr', 'hr'], ['hl', 'hr']],
  top: [['sl', 'sr'], ['sl', 'al'], ['sr', 'ar'], ['al', 'hl'], ['ar', 'hr'], ['hl', 'hr']],
};
export const ANCHOR_DEFAULTS = {
  pants: {
    wl: [0.2, 0.05], wr: [0.8, 0.05], c: [0.5, 0.38], lko: [0.15, 0.66], lki: [0.44, 0.66], rki: [0.56, 0.66], rko: [0.85, 0.66],
    lo: [0.12, 0.95], li: [0.42, 0.95], ri: [0.58, 0.95], ro: [0.88, 0.95],
  },
  skirt: { wl: [0.2, 0.05], wr: [0.8, 0.05], hl: [0.1, 0.95], hr: [0.9, 0.95] },
  top: { sl: [0.3, 0.08], sr: [0.7, 0.08], al: [0.25, 0.35], ar: [0.75, 0.35], hl: [0.25, 0.95], hr: [0.75, 0.95] },
};
export const anchorSetFor = cat => ({
  pantalon: 'pants', shorts: 'pants', falda: 'skirt',
  camiseta: 'top', camisa: 'top', jersey: 'top', chaqueta: 'top', abrigo: 'top', vestido: 'top',
}[cat] || null);
// Solo valen si se marcaron para el tipo de prenda actual.
export const itemAnchors = item => (item?.anchors && item.anchors.set === anchorSetFor(item.category) ? item.anchors.pts : null);

// Silueta de la prenda en la foto: solo la mancha opaca más grande (se ignoran restos sueltos del recorte).
const maskCache = new WeakMap();

export function garmentMask(img) {
  if (maskCache.has(img)) return maskCache.get(img);
  const w = 200, h = Math.max(1, Math.round(200 * img.naturalHeight / img.naturalWidth));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  if (!px.some((v, i) => i % 4 === 3 && v < 200)) { maskCache.set(img, null); return null; }
  const label = new Int32Array(w * h).fill(-1);
  let best = -1, bestSize = 0;
  for (let p = 0, id = 0; p < w * h; p++) {
    if (label[p] !== -1 || px[p * 4 + 3] <= 60) continue;
    let size = 0;
    const stack = [p];
    label[p] = id;
    while (stack.length) {
      const q = stack.pop();
      size++;
      const x = q % w;
      for (const n of [x > 0 ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w]) {
        if (n >= 0 && n < w * h && label[n] === -1 && px[n * 4 + 3] > 60) { label[n] = id; stack.push(n); }
      }
    }
    if (size > bestSize) { bestSize = size; best = id; }
    id++;
  }
  const inMain = (x, y) => label[y * w + x] === best;
  const spans = Array.from({ length: h }, (_, y) => {
    let L = w, R = -1;
    for (let x = 0; x < w; x++) if (inMain(x, y)) { if (x < L) L = x; if (x > R) R = x; }
    return R >= L ? [L, R] : null;
  });
  const width = y => (spans[y] ? spans[y][1] - spans[y][0] : 0);
  const filled = spans.map((s, y) => (s ? y : -1)).filter(y => y >= 0);
  const gTop = filled[0], gBot = filled[filled.length - 1];
  const maxW = Math.max(...filled.map(width));
  // Cintura: primera fila casi tan ancha como la prenda. Bajos: última fila donde aún están las dos perneras.
  let waist = gTop;
  while (waist < gBot && width(waist) < maxW * 0.7) waist++;
  let hem = gBot;
  while (hem > waist && width(hem) < maxW * 0.7) hem--;
  const m = { w, h, inMain, spans, width, gTop, gBot, maxW, waist, hem };
  maskCache.set(img, m);
  return m;
}

// Propuesta automática de puntos a partir de la silueta de la prenda.
export function suggestAnchors(set, img) {
  const m = garmentMask(img);
  if (!m) return structuredClone(ANCHOR_DEFAULTS[set]);
  const { w, h, inMain, spans, width, gTop, gBot, maxW, waist } = m;
  const P = (x, y) => [x / (w - 1), y / (h - 1)];
  const sideRun = (y, left, mid) => {
    let a = w, b = -1;
    for (let x = 0; x < w; x++) if (inMain(x, y) && (left ? x < mid : x > mid)) { a = Math.min(a, x); b = Math.max(b, x); }
    return b >= a ? [a, b] : null;
  };
  if (set === 'pants') {
    // Cintura: justo bajo el borde superior, en la primera fila que ya tiene casi todo el ancho de la cinturilla.
    const H = gBot - gTop;
    let band = 0;
    for (let y = gTop; y <= gTop + H * 0.08; y++) band = Math.max(band, width(y));
    let wy = gTop;
    while (wy < gTop + H * 0.08 && width(wy) < band * 0.9) wy++;
    const [L, R] = spans[wy];
    const mid = Math.round((L + R) / 2);
    // Entrepierna: bajando por el centro desde debajo de la cinturilla, donde la tela se acaba.
    let cy = Math.round(wy + H * 0.12);
    while (cy < gBot && !inMain(mid, cy)) cy++;
    while (cy < gBot && inMain(mid, cy)) cy++;
    // Cada bajo se mide un poco por encima de su punto más bajo, para no caer en la esquina del dobladillo.
    const leg = left => {
      let y = gBot;
      while (y > cy && !sideRun(y, left, mid)) y--;
      y = Math.max(cy, y - Math.round(H * 0.03));
      // Rodilla: algo por debajo de la mitad entre la entrepierna y el bajo.
      const ky = Math.round(cy + (y - cy) * 0.48);
      return { y, r: sideRun(y, left, mid) || [mid, mid], ky, k: sideRun(ky, left, mid) || [mid, mid] };
    };
    const lg = leg(true), rg = leg(false);
    return {
      wl: P(L, wy), wr: P(R, wy), c: P(mid, cy),
      lko: P(lg.k[0], lg.ky), lki: P(lg.k[1], lg.ky), rki: P(rg.k[0], rg.ky), rko: P(rg.k[1], rg.ky),
      lo: P(lg.r[0], lg.y), li: P(lg.r[1], lg.y), ri: P(rg.r[0], rg.y), ro: P(rg.r[1], rg.y),
    };
  }
  if (set === 'skirt') {
    const [L, R] = spans[waist];
    let y = gBot;
    while (y > waist && width(y) < (R - L) * 0.75) y--;
    const [hl, hr] = spans[y] || [L, R];
    return { wl: P(L, waist), wr: P(R, waist), hl: P(hl, y), hr: P(hr, y) };
  }
  // Partes de arriba: la fila más ancha suele ser la de las mangas; donde se estrecha empieza el cuerpo.
  const H = gBot - gTop;
  let widest = gTop;
  for (let y = gTop; y < gTop + H * 0.6; y++) if (width(y) > width(widest)) widest = y;
  let torso = widest;
  while (torso < gBot - H * 0.2 && width(torso) >= maxW * 0.8) torso++;
  if (torso >= gBot - H * 0.2) torso = Math.round(gTop + H * 0.3);
  const [tl, tr] = spans[torso + 2] || spans[torso];
  const armY = Math.max(gTop, torso - Math.round(H * 0.04));
  const shY = Math.round(gTop + (armY - gTop) * 0.15);
  // Bajo: la última fila que aún tiene casi todo el ancho del cuerpo (si el bajo va inclinado, la esquina que cuelga no cuenta).
  let hemY = gBot;
  while (hemY > torso && width(hemY) < (tr - tl) * 0.75) hemY--;
  const [hl, hr] = spans[hemY] || [tl, tr];
  const inset = (tr - tl) * 0.04;
  return { sl: P(tl + inset, shY), sr: P(tr - inset, shY), al: P(tl, armY), ar: P(tr, armY), hl: P(hl, hemY), hr: P(hr, hemY) };
}

// Dónde debe caer cada punto en el maniquí (unidades del dibujo). src: puntos en píxeles de la foto.
export function anchorTargets(set, src, item) {
  const { shoulder, bust, waist, hip, crotch, ankle } = body.lm;
  const hw = body.halfWidthAt;
  const mirror = p => [2 * CX - p[0], p[1]];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
  const avg = (a, b) => (a + b) / 2;
  if (set === 'pants') {
    const topY = waist + (hip - waist) * 0.35; // el pantalón se lleva algo por debajo de la cintura natural
    const crY = crotch + 6;
    const wl = [CX - hw(topY) - 6, topY];
    const s = (2 * (CX - wl[0])) / dist(src.wl, src.wr);
    const hemY = item.category === 'pantalon' ? ankle + 6 : crY + s * (avg(src.lo[1], src.ro[1]) - src.c[1]);
    // Cada pernera se centra en su pierna y conserva el ancho del corte (pitillo, recto, ancho...), nunca menos que la pierna.
    const legAt = (y, srcW) => {
      const outer = hw(y), inner = body.innerAt(y) || 6;
      const center = CX - (outer + inner) / 2;
      const width = Math.max(outer - inner + 10, s * srcW);
      return [[center - width / 2, y], [Math.min(CX - 1, center + width / 2), y]];
    };
    const [lo, li] = legAt(hemY, avg(dist(src.lo, src.li), dist(src.ri, src.ro)));
    const out = { wl, wr: mirror(wl), c: [CX, crY], lo, li, ri: mirror(li), ro: mirror(lo) };
    // Rodillas (si están marcadas): a la misma proporción entre entrepierna y bajo que en la foto.
    if (src.lko && src.rko) {
      const frac = Math.min(0.9, Math.max(0.1, (avg(src.lko[1], src.rko[1]) - src.c[1]) / Math.max(1, avg(src.lo[1], src.ro[1]) - src.c[1])));
      const [lko, lki] = legAt(crY + (hemY - crY) * frac, avg(dist(src.lko, src.lki), dist(src.rki, src.rko)));
      Object.assign(out, { lko, lki, rki: mirror(lki), rko: mirror(lko) });
    }
    return out;
  }
  if (set === 'skirt') {
    const topY = waist + (hip - waist) * 0.25;
    const wl = [CX - hw(topY) - 6, topY];
    const s = (2 * (CX - wl[0])) / dist(src.wl, src.wr);
    const hemY = topY + s * (avg(src.hl[1], src.hr[1]) - avg(src.wl[1], src.wr[1]));
    const half = Math.max(hw(hemY) + 8, (s * dist(src.hl, src.hr)) / 2);
    return { wl, wr: mirror(wl), hl: [CX - half, hemY], hr: [CX + half, hemY] };
  }
  const ease = { outer: 10, mid: 7 }[GROUP[item.category]] ?? 4;
  // La costura del hombro va sobre el hombro real, entre el cuello y la parte más ancha del deltoides
  // (el «shoulder» del modelo es la fila más ancha, que cae algo más abajo).
  const seamY = shoulder - (shoulder - body.lm.neck) * 0.35;
  const sl = [CX - (hw(seamY) - 6 + ease), seamY];
  const armY = shoulder + (waist - shoulder) * 0.3;
  const al = [CX - (Math.min(hw(armY), hw(bust)) + 4 + ease), armY];
  const s = (2 * (CX - al[0])) / dist(src.al, src.ar);
  const hemY = armY + s * (avg(src.hl[1], src.hr[1]) - avg(src.al[1], src.ar[1]));
  const half = Math.max(hw(Math.min(hemY, ankle)) + 6 + ease, (s * dist(src.hl, src.hr)) / 2);
  return { sl, sr: mirror(sl), al, ar: mirror(al), hl: [CX - half, hemY], hr: [CX + half, hemY] };
}

// Deformación por puntos de control (mínimos cuadrados móviles, versión afín): cada punto de la foto
// se mueve según los puntos marcados que tiene más cerca, así la prenda sigue al cuerpo sin romperse.
export function mls(src, dst, v) {
  let sw = 0, px = 0, py = 0, qx = 0, qy = 0;
  const ws = [];
  for (let i = 0; i < src.length; i++) {
    const d2 = (src[i][0] - v[0]) ** 2 + (src[i][1] - v[1]) ** 2;
    if (d2 < 1e-6) return dst[i];
    ws.push(1 / d2);
  }
  ws.forEach((w, i) => { sw += w; px += w * src[i][0]; py += w * src[i][1]; qx += w * dst[i][0]; qy += w * dst[i][1]; });
  px /= sw; py /= sw; qx /= sw; qy /= sw;
  let a11 = 0, a12 = 0, a22 = 0, b11 = 0, b12 = 0, b21 = 0, b22 = 0;
  ws.forEach((w, i) => {
    const sx = src[i][0] - px, sy = src[i][1] - py, tx = dst[i][0] - qx, ty = dst[i][1] - qy;
    a11 += w * sx * sx; a12 += w * sx * sy; a22 += w * sy * sy;
    b11 += w * sx * tx; b12 += w * sx * ty; b21 += w * sy * tx; b22 += w * sy * ty;
  });
  const det = a11 * a22 - a12 * a12;
  if (Math.abs(det) < 1e-9) return [v[0] - px + qx, v[1] - py + qy];
  const m11 = (a22 * b11 - a12 * b21) / det, m12 = (a22 * b12 - a12 * b22) / det;
  const m21 = (a11 * b21 - a12 * b11) / det, m22 = (a11 * b22 - a12 * b12) / det;
  const dx = v[0] - px, dy = v[1] - py;
  return [dx * m11 + dy * m21 + qx, dx * m12 + dy * m22 + qy];
}

// Puntos de la prenda: los marcados a mano o, si no hay, los que propone el análisis de la foto.
// Sin fondo transparente no se puede analizar la silueta, así que no hay puntos automáticos.
export function garmentAnchors(item, img) {
  const set = anchorSetFor(item.category);
  if (!set || !img.naturalWidth) return null;
  const saved = itemAnchors(item);
  if (saved) return { set, pts: saved, auto: false };
  if (!garmentMask(img)) return null;
  return { set, pts: suggestAnchors(set, img), auto: true };
}

// Calcula dónde cae cada punto en el cuerpo. Los puntos de la foto (src, 0-1) viajan con la capa.
export function fitWithAnchors(l, item, img) {
  const a = garmentAnchors(item, img);
  if (!a) return false;
  const px = Object.fromEntries(Object.entries(a.pts).map(([k, [u, v]]) => [k, [u * img.naturalWidth, v * img.naturalHeight]]));
  l.fit = { set: a.set, src: a.pts, auto: a.auto, dst: anchorTargets(a.set, px, item) };
  l.mesh = null;
  return true;
}

// Ajuste al cuerpo: por puntos (marcados o automáticos); si no se puede, el aproximado para prendas de abajo.
export function autoFitLayer(l, item, img) {
  if (fitWithAnchors(l, item, img)) return true;
  if (GROUP[item.category] === 'bottom') return autoFit(l, item, img);
  return false;
}

// ---------- Ajuste aproximado (prendas de abajo sin puntos marcados) ----------
// Para cada fila de la rejilla mide dónde empieza y acaba la prenda en la foto
// y la deforma para que esos bordes caigan sobre el contorno del maniquí, con un poco de holgura.
export function garmentExtents(img) {
  const m = garmentMask(img);
  if (!m) return { rows: MESH_ROWS.map(() => [0, 1]), top: 0, bottom: 1 };
  const { w, h, spans, gTop, gBot, waist, hem } = m;
  const sampleAt = y => {
    let L = w, R = -1;
    for (let yy = Math.max(gTop, y - 3); yy <= Math.min(gBot, y + 3); yy++) {
      if (spans[yy]) { L = Math.min(L, spans[yy][0]); R = Math.max(R, spans[yy][1]); }
    }
    return R > L ? [L / (w - 1), R / (w - 1)] : [0, 1];
  };
  const rows = MESH_ROWS.map((v, r) => {
    if (r === 0) return sampleAt(waist);
    if (r === MESH_ROWS.length - 1) return sampleAt(hem);
    return sampleAt(Math.min(hem, Math.max(waist, Math.round(v * (h - 1)))));
  });
  return { rows, top: gTop / (h - 1), bottom: gBot / (h - 1) };
}

export function autoFit(l, item, img) {
  if (!img.naturalWidth) return false;
  const { rows, top, bottom } = garmentExtents(img);
  const { waist, hip, ankle } = body.lm;
  const topY = waist + (hip - waist) * 0.35; // el pantalón se lleva algo por debajo de la cintura natural
  const target = (y, v) => {
    const half = body.halfWidthAt(y) + 6 + 6 * v; // más holgura hacia los bajos
    return [CX - half, CX + half];
  };
  // Fila de la cintura: fija el ancho y la posición de la foto.
  const [lt0, rt0] = target(topY, 0);
  const [L0, R0] = rows[0];
  const W = (rt0 - lt0) / Math.max(0.05, R0 - L0);
  const a0 = lt0 - W * L0;
  const naturalH = W * (img.naturalHeight / img.naturalWidth);
  // Pantalón largo hasta los tobillos; faldas y shorts conservan su largo natural.
  // Solo cuenta el alto real de la prenda, no los márgenes transparentes de la foto.
  const span = Math.max(0.05, bottom - top);
  const fullH = item.category === 'pantalon' ? (ankle + 6 - topY) / span : naturalH;
  const imageTop = topY - top * fullH;
  const bottomY = topY + span * fullH;
  Object.assign(l, { w: W, x: a0 + W / 2, y: imageTop, sy: fullH / naturalH });
  // Cada fila de la rejilla se encaja en el contorno del cuerpo a la altura donde cae la prenda.
  const rowY = r => Math.min(bottomY, Math.max(topY, imageTop + MESH_ROWS[r] * fullH));
  l.mesh = MESH_ROWS.flatMap((v, r) => {
    const [lt, rt] = target(rowY(r), v);
    const [L, R] = rows[r];
    // Nunca más del doble ni menos de la mitad del ancho de la cintura: evita deformaciones extremas.
    const b = Math.min(W * 2, Math.max(W * 0.5, (rt - lt) / Math.max(0.05, R - L)));
    const a = (lt + rt) / 2 - b * (L + R) / 2;
    return MESH_COLS.map(u => [(a + b * u - a0) / W - u, 0]);
  });
  return true;
}
