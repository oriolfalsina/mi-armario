// Modelo de cuerpo: siluetas reales (models/*.svg) que se ensanchan o estrechan por zonas según tus medidas.
// Se rasterizan a 2x (800×1600) y de ahí se miden el contorno y las alturas clave del cuerpo.
// Todo en unidades del dibujo: 400×800, centro en x = 200.
import { loadImage } from '/core/client/images.js';

export const VB_W = 400, VB_H = 800, CX = 200;
const RES = 2;

export const MODELS = {
  hombre: { label: 'Hombre', ref: { shoulders: 116, bust: 98, waist: 84, hips: 98 } },
  mujer: { label: 'Mujer', ref: { shoulders: 100, bust: 88, waist: 68, hips: 94 } },
  'mujer-curvas': { label: 'Mujer con curvas', ref: { shoulders: 104, bust: 104, waist: 88, hips: 114 } },
};

export function modelName(profile) {
  if (MODELS[profile.mannequin]) return profile.mannequin;
  return profile.style === 'femenino' ? 'mujer' : 'hombre';
}

// Tramos opacos de una fila de píxeles: [[inicio, fin], ...].
function rowRuns(px, w, y) {
  const runs = [];
  let start = -1;
  for (let x = 0; x <= w; x++) {
    const on = x < w && px[(y * w + x) * 4 + 3] > 40;
    if (on && start < 0) start = x;
    if (!on && start >= 0) { runs.push([start, x - 1]); start = -1; }
  }
  return runs;
}

// Medio ancho del cuerpo en una fila: el tramo central (torso) o, en las piernas, los dos tramos más cercanos al centro.
// Así se ignoran los brazos cuando van separados del cuerpo, y las manos.
function bodyHalfAtRow(px, w, y) {
  const c = w / 2;
  const runs = rowRuns(px, w, y);
  const mid = runs.find(([a, b]) => a <= c && b >= c);
  if (mid) return Math.max(c - mid[0], mid[1] - c);
  const left = runs.filter(([, b]) => b < c).pop();
  const right = runs.find(([a]) => a > c);
  return Math.max(left ? c - left[0] : 0, right ? right[1] - c : 0);
}

const cache = {};

export async function buildBody(profile) {
  const name = modelName(profile);
  const m = profile.measurements || {};
  const key = name + JSON.stringify(m);
  if (cache[key]) return cache[key];

  const W = VB_W * RES, H = VB_H * RES, top = 20 * RES, bottom = 780 * RES;
  const svg = await loadImage(`/modules/body/models/${name}.svg`);
  // 1. Silueta original recortada y centrada en el lienzo.
  const tmp = document.createElement('canvas');
  const k0 = 2000 / svg.naturalHeight;
  tmp.width = Math.round(svg.naturalWidth * k0);
  tmp.height = 2000;
  const tctx = tmp.getContext('2d', { willReadFrequently: true });
  tctx.drawImage(svg, 0, 0, tmp.width, tmp.height);
  const tpx = tctx.getImageData(0, 0, tmp.width, tmp.height).data;
  let x0 = tmp.width, x1 = 0, y0 = tmp.height, y1 = 0;
  for (let y = 0; y < tmp.height; y++) for (let x = 0; x < tmp.width; x++) {
    if (tpx[(y * tmp.width + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  const k = (bottom - top) / (y1 - y0);
  const base = document.createElement('canvas');
  base.width = W;
  base.height = H;
  const bctx = base.getContext('2d', { willReadFrequently: true });
  bctx.drawImage(tmp, x0, y0, x1 - x0 + 1, y1 - y0 + 1, W / 2 - ((x1 - x0) * k) / 2, top, (x1 - x0) * k, (y1 - y0) * k);

  // 2. Alturas clave medidas sobre la silueta original.
  const bpx = bctx.getImageData(0, 0, W, H).data;
  const half = y => bodyHalfAtRow(bpx, W, y);
  const at = f => Math.round(top + f * (bottom - top));
  const argBest = (from, to, better) => {
    let best = from;
    for (let y = from; y <= to; y++) if (better(half(y), half(best))) best = y;
    return best;
  };
  const neck = argBest(at(0.1), at(0.19), (a, b) => a < b);
  const shoulder = argBest(neck, at(0.24), (a, b) => a > b);
  const waist = argBest(at(0.33), at(0.45), (a, b) => a < b);
  let crotch = waist;
  while (crotch < at(0.7) && bpx[(crotch * W + W / 2) * 4 + 3] > 40) crotch++;
  // La cadera: la parte más ancha entre la cintura y algo por encima de la entrepierna.
  const hip = argBest(waist, Math.round(crotch - (crotch - waist) * 0.2), (a, b) => a > b);
  const ankle = argBest(at(0.86), at(0.95), (a, b) => a < b);
  const bust = Math.round(shoulder + (waist - shoulder) * 0.35);
  const knee = Math.round(crotch + (ankle - crotch) * 0.47);

  // 3. Factor de ancho por zona: tus medidas frente a las de referencia de la silueta.
  const ref = MODELS[name].ref;
  const f = k2 => (m[k2] ? Math.min(1.3, Math.max(0.78, m[k2] / ref[k2])) : null);
  const fB = f('bust') ?? 1, fW = f('waist') ?? 1, fH = f('hips') ?? 1, fS = f('shoulders') ?? fB;
  const stops = [[0, 1], [neck, 1], [shoulder, fS], [bust, fB], [waist, fW], [hip, fH], [crotch, fH],
    [knee, 1 + (fH - 1) * 0.6], [ankle, 1 + (fH - 1) * 0.3], [H, 1 + (fH - 1) * 0.3]];
  const sxAt = y => {
    for (let i = 1; i < stops.length; i++) {
      const [ya, a] = stops[i - 1], [yb, b] = stops[i];
      if (y <= yb) return a + (b - a) * ((y - ya) / Math.max(1, yb - ya));
    }
    return 1;
  };

  // 4. Silueta adaptada: cada fila se estira en horizontal desde el centro y se pinta color piel.
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const octx = out.getContext('2d', { willReadFrequently: true });
  for (let y = 0; y < H; y++) {
    const sx = sxAt(y);
    octx.drawImage(base, 0, y, W, 1, W / 2 - (W / 2) * sx, y, W * sx, 1);
  }
  octx.globalCompositeOperation = 'source-in';
  octx.fillStyle = '#e3d5c9';
  octx.fillRect(0, 0, W, H);
  const opx = octx.getImageData(0, 0, W, H).data;
  const halfW = new Float32Array(H), innerW = new Float32Array(H);
  for (let y = 0; y < H; y++) {
    halfW[y] = bodyHalfAtRow(opx, W, y) / RES;
    if (y > crotch) {
      const runs = rowRuns(opx, W, y);
      const right = runs.find(([a]) => a > W / 2), left = runs.filter(([, b]) => b < W / 2).pop();
      if (right && left) innerW[y] = ((right[0] - W / 2) + (W / 2 - left[1])) / 2 / RES;
    }
  }

  const u = v => v / RES;
  const at2 = arr => y => arr[Math.min(arr.length - 1, Math.max(0, Math.round(y * RES)))];
  return (cache[key] = {
    url: out.toDataURL('image/png'),
    // Distancia del centro al borde exterior del cuerpo a una altura dada.
    halfWidthAt: at2(halfW),
    // Distancia del centro al borde interior de cada pierna (0 por encima de la entrepierna).
    innerAt: at2(innerW),
    lm: { neck: u(neck), shoulder: u(shoulder), bust: u(bust), waist: u(waist), hip: u(hip), crotch: u(crotch), knee: u(knee), ankle: u(ankle) },
  });
}
