// Color principal de cada prenda (sacado de su foto) y su familia, para filtrar y ordenar el armario.
import { loadImage } from './images.js';

// Familias en el orden en que se muestran: de claro a oscuro, pasando por el círculo cromático.
export const FAMILIES = [
  ['blanco', 'Blanco', '#F5F5F2'], ['beige', 'Beige', '#D9C4A2'], ['amarillo', 'Amarillo', '#E6C14A'],
  ['naranja', 'Naranja', '#E2803A'], ['rojo', 'Rojo', '#C53A2F'], ['rosa', 'Rosa', '#E28FB0'],
  ['morado', 'Morado', '#8C66B8'], ['azul', 'Azul', '#3A6DC2'], ['verde', 'Verde', '#4F8A58'],
  ['marron', 'Marrón', '#7A5236'], ['gris', 'Gris', '#8E8E93'], ['negro', 'Negro', '#1C1C1E'],
];
export const familyIndex = id => FAMILIES.findIndex(([f]) => f === id);

export function hexToHsl(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}

export const lightness = hex => (hex ? hexToHsl(hex)[2] : 0.5);

export function colorFamily(hex) {
  if (!hex) return null;
  const [h, s, l] = hexToHsl(hex);
  if (l < 0.16) return 'negro';
  if (s < 0.14) return l > 0.82 ? 'blanco' : l < 0.28 ? 'negro' : 'gris';
  if (l > 0.9) return 'blanco';
  if (h >= 15 && h < 50 && (s < 0.45 || l < 0.42)) return l < 0.45 ? 'marron' : 'beige';
  if (h < 15 || h >= 345) return 'rojo';
  if (h < 40) return 'naranja';
  if (h < 68) return 'amarillo';
  if (h < 165) return 'verde';
  if (h < 255) return 'azul';
  if (h < 290) return 'morado';
  return 'rosa';
}

// Color más frecuente de la prenda. Con fondo transparente cuenta solo la prenda;
// si la foto tiene fondo, descarta los píxeles parecidos a las esquinas.
export async function dominantColor(src) {
  const img = await loadImage(src);
  const size = 64;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, size, size);
  const px = ctx.getImageData(0, 0, size, size).data;
  const hasAlpha = px.some((v, i) => i % 4 === 3 && v < 200);
  const corner = [0, 1, 2].map(k => (px[k] + px[(size - 1) * 4 + k] + px[(size * (size - 1)) * 4 + k] + px[(size * size - 1) * 4 + k]) / 4);
  const buckets = new Map();
  for (let i = 0; i < px.length; i += 4) {
    const [r, g, b, a] = [px[i], px[i + 1], px[i + 2], px[i + 3]];
    if (hasAlpha ? a < 200 : Math.abs(r - corner[0]) + Math.abs(g - corner[1]) + Math.abs(b - corner[2]) < 60) continue;
    const key = (r >> 4) * 256 + (g >> 4) * 16 + (b >> 4);
    const e = buckets.get(key) || [0, 0, 0, 0];
    e[0]++; e[1] += r; e[2] += g; e[3] += b;
    buckets.set(key, e);
  }
  // Se agrupan los cubos vecinos para que las sombras y pliegues de un mismo color sumen juntos.
  let best = null, bestScore = 0;
  for (const [key, e] of buckets) {
    let score = 0;
    const [r0, g0, b0] = [key >> 8, (key >> 4) & 15, key & 15];
    for (const [k2, e2] of buckets) {
      const [r1, g1, b1] = [k2 >> 8, (k2 >> 4) & 15, k2 & 15];
      if (Math.abs(r0 - r1) <= 1 && Math.abs(g0 - g1) <= 1 && Math.abs(b0 - b1) <= 1) score += e2[0];
    }
    if (score > bestScore) { bestScore = score; best = e; }
  }
  if (!best) return null;
  return '#' + [best[1], best[2], best[3]].map(v => Math.round(v / best[0]).toString(16).padStart(2, '0')).join('');
}

// Palabras de color que se escriben en la ficha → familia. Manda el texto: las fotos de ropa de tonos
// apagados salen casi grises, pero «verde agua» o «lila» dicen bien qué color es.
const WORDS = [
  ['blanco', ['blanc']], ['beige', ['beige', 'crudo', 'hueso', 'arena', 'camel', 'crema']],
  ['amarillo', ['amarill', 'mostaza']], ['naranja', ['naranja', 'coral', 'teja']],
  ['rojo', ['rojo', 'roja', 'granate', 'burdeos', 'vino']], ['rosa', ['rosa', 'fucsia']],
  ['morado', ['lila', 'morad', 'malva', 'violeta', 'lavanda']],
  ['azul', ['azul', 'marino', 'denim', 'vaquer', 'tejan', 'celeste', 'turquesa', 'indigo', 'añil']],
  ['verde', ['verde', 'caqui', 'kaki', 'oliva', 'menta']],
  ['marron', ['marr', 'chocolate', 'topo', 'tostado', 'cuero', 'cafe', 'café']],
  ['gris', ['gris', 'plata', 'antracita', 'plomo']], ['negro', ['negr']],
];

export function textFamily(text) {
  const t = String(text || '').toLowerCase();
  let best = null, at = Infinity;
  for (const [fam, words] of WORDS) for (const w of words) {
    const i = t.indexOf(w);
    if (i >= 0 && i < at) { at = i; best = fam; }
  }
  return best;
}

// Familia de una prenda: la del texto de la ficha o, si no hay, la de su foto.
export const familyOf = item => familiesOf(item)[0] || null;

// Matices con nombre propio (los que se escriben en la ficha) → su tono. Si no hay matiz, se usa el de la familia.
const SHADES = {
  'azul marino': '#1F2F5C', marino: '#1F2F5C', 'azul claro': '#A9C9E6', celeste: '#9CC7E8', 'azul verdoso': '#3F8A8C',
  'azul petroleo': '#1F5A6E', 'azul pizarra': '#5A6B78', pizarra: '#5A6B78', 'gris azulado': '#6E8190',
  'verde agua': '#8FC1B5', agua: '#8FC1B5', 'verde salvia': '#9CAF88', salvia: '#9CAF88', 'verde pistacho': '#A8C686',
  pistacho: '#A8C686', 'verde lima': '#7CC242', lima: '#7CC242', 'verde oliva': '#6B7046', oliva: '#6B7046',
  'verde petroleo': '#1F5A5E', petroleo: '#1F5A5E', 'verde oscuro': '#2F4A3A', 'verde caqui': '#7D7B57', caqui: '#7D7B57', kaki: '#7D7B57',
  'rojo teja': '#B5523B', teja: '#B5523B', 'marron topo': '#8B7D70', topo: '#8B7D70', lila: '#B7A6D9',
  'gris claro': '#C7C7CC', crudo: '#EDE6D6', beige: '#D9C4A2', blanco: '#F5F5F2', negro: '#1C1C1E',
};
const SHADE_KEYS = Object.keys(SHADES).sort((a, b) => b.length - a.length);
const plain = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// Hasta dos colores por prenda ({ hex, family }): los del texto de la ficha («blanco y azul marino») o, si no hay, el de la foto.
export function colorParts(item) {
  const parts = plain(item.colors).split(/,|\by\b|\/|\+/).map(s => s.trim()).filter(Boolean);
  const out = [];
  for (const part of parts) {
    const family = textFamily(part);
    if (!family) continue;
    const key = SHADE_KEYS.find(k => part.includes(k));
    out.push({ hex: key ? SHADES[key] : FAMILIES[familyIndex(family)][2], family, name: part });
    if (out.length === 2) break;
  }
  if (!out.length && item.swatch) out.push({ hex: item.swatch, family: colorFamily(item.swatch), name: '' });
  return out;
}
export const familiesOf = item => colorParts(item).map(p => p.family).filter(Boolean);
