// Categorías de prenda y reglas de color compartidas por los módulos.
import { norm } from './dom.js';

export const CATEGORIES = {
  camiseta: 'Camiseta', camisa: 'Camisa', jersey: 'Jersey / sudadera', chaqueta: 'Chaqueta', abrigo: 'Abrigo',
  pantalon: 'Pantalón', falda: 'Falda', shorts: 'Shorts', vestido: 'Vestido / mono',
  calzado: 'Calzado',
  gorra: 'Gorra / sombrero', gafas: 'Gafas', bufanda: 'Bufanda / collar', guantes: 'Guantes',
  reloj: 'Reloj / pulsera', anillo: 'Anillo', cinturon: 'Cinturón', bolso: 'Bolso / mochila',
  accesorio: 'Otro accesorio',
};

// Hueco que ocupa cada categoría en un look o en el maniquí.
export const GROUP = {
  // Capas: base (top), intermedia (mid: va encima de la base) y exterior (outer).
  camiseta: 'top', camisa: 'top', jersey: 'mid',
  pantalon: 'bottom', falda: 'bottom', shorts: 'bottom',
  vestido: 'onepiece', chaqueta: 'outer', abrigo: 'outer', calzado: 'shoes',
  gorra: 'accessory', gafas: 'accessory', bufanda: 'accessory', guantes: 'accessory', reloj: 'accessory',
  anillo: 'accessory', cinturon: 'accessory', bolso: 'accessory', accesorio: 'accessory',
};

// Hueco del inventario de cada categoría (como el muñeco de un juego: cada pieza tiene su sitio).
export const SLOT = {
  camiseta: 'torso', camisa: 'torso', jersey: 'mid', chaqueta: 'outer', abrigo: 'outer',
  pantalon: 'legs', falda: 'legs', shorts: 'legs', vestido: 'dress', calzado: 'feet',
  gorra: 'head', gafas: 'eyes', bufanda: 'neck', guantes: 'hands', reloj: 'wrist', anillo: 'ring',
  cinturon: 'belt', bolso: 'bag', accesorio: 'other',
};
// Categorías que caben en un hueco (ringL/ringR son los dos anillos; el vestido ocupa torso, cinturón y piernas).
export const slotCategories = slot => {
  const s = slot.startsWith('ring') ? 'ring' : slot;
  return Object.keys(SLOT).filter(c => SLOT[c] === s || (s === 'torso' && SLOT[c] === 'dress'));
};

export const SEASONS = ['primavera', 'verano', 'otoño', 'invierno'];

// Etiquetas: para qué o cuándo usas la prenda (una prenda puede tener varias o ninguna).
// La categoría dice qué es; la etiqueta, para qué. Se pueden crear etiquetas propias.
export const TAGS = {
  deporte: ['Deporte', 'dumbbell'], diario: ['Día a día', 'calendar'], casa: ['Casa', 'home'],
  trabajo: ['Trabajo', 'briefcase'], playa: ['Playa', 'sun'], fiesta: ['Fiesta', 'star'], viaje: ['Viaje', 'suitcase'],
};
export const tagsOf = item => item.tags || [];
export const tagLabel = tag => TAGS[tag]?.[0] || tag[0].toUpperCase() + tag.slice(1);
export const tagIcon = tag => TAGS[tag]?.[1] || 'tag';
// Ropa solo de deporte: con la etiqueta «deporte» y sin «día a día».
export const isSportOnly = item => tagsOf(item).includes('deporte') && !tagsOf(item).includes('diario');

const NEUTRALS = ['blanc', 'negr', 'gris', 'beige', 'camel', 'marino', 'crudo', 'marr', 'denim', 'vaquer', 'tejan', 'arena', 'hueso', 'topo', 'kaki', 'caqui'];

export const isNeutral = item => {
  const c = norm(item.colors);
  return !c || c.split(/[,y/]+/).every(part => NEUTRALS.some(n => part.includes(n)) || !part.trim());
};
export const isPatterned = item => item.pattern && !/^liso/.test(norm(item.pattern));

export const categoryOptions = () => Object.entries(CATEGORIES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
