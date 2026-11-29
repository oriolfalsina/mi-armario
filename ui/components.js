// Componentes de interfaz compartidos (atomic design): iconos, miniaturas, tarjetas de prenda y estados vacíos.
// Los estilos de cada pieza están en ui/components.css.
import { esc } from '/core/client/dom.js';
import { CATEGORIES, GROUP, SLOT, tagsOf, tagLabel, tagIcon } from '/core/client/catalog.js';
import { colorParts } from '/core/client/colors.js';

// Iconos de trazo, 24×24. Los módulos los nombran en su module.json ("icon").
export const ICONS = {
  hanger: 'M12 6.6V6a2 2 0 1 0-2-2 M12 6.6 3.3 13c-1 .7-.5 2.2.7 2.2h16c1.2 0 1.7-1.5.7-2.2L12 6.6z M5 19h14',
  layers: 'M12 3 3 7.5l9 4.5 9-4.5L12 3z M3 12l9 4.5 9-4.5 M3 16.5 12 21l9-4.5',
  mannequin: 'M12 2.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4z M8 8.5h8l-1.2 6.5H9.2L8 8.5z M12 15v5.5 M8.5 20.5h7',
  checklist: 'M10 6h10 M10 12h10 M10 18h10 M3.5 6l1.5 1.5L7.5 5 M3.5 12l1.5 1.5L7.5 11 M3.5 18l1.5 1.5L7.5 17',
  tape: 'M9.5 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12z M9.5 8.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z M9.5 16H21v3.5H13 M16.5 16v2 M19.5 16v2',
  gear: 'M4 6h9 M17 6h3 M15 4v4 M4 12h3 M11 12h9 M9 10v4 M4 18h11 M19 18h1 M17 16v4',
  plus: 'M12 5v14 M5 12h14',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z M15.5 15.5 20 20',
  close: 'M6 6l12 12 M18 6 6 18',
  // Huecos del inventario
  cap: 'M4 15a8 8 0 0 1 16 0 M2 15h20 M12 7V5',
  glasses: 'M6.5 9a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z M17.5 9a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z M10 12.5h4 M3 11 2 9 M21 11l1-2',
  scarf: 'M7 4c3 2 7 2 10 0 M7 4v5c3 2 7 2 10 0V4 M14 10.5V20l3-1v-9',
  jacket: 'M8 3 4 5v16h6V9l2-3 2 3v12h6V5l-4-2-2 3h-4L8 3z',
  tshirt: 'M8 3 3 6l2 5 3-1v11h8V10l3 1 2-5-5-3c-.5 1.5-2 2.5-4 2.5S8.5 4.5 8 3z',
  glove: 'M8 21v-5l-3-4V7.5a1.5 1.5 0 0 1 3 0V11V4.5a1.5 1.5 0 0 1 3 0V10V3.5a1.5 1.5 0 0 1 3 0V10V5.5a1.5 1.5 0 0 1 3 0V15l-2 3v3',
  watch: 'M12 8a5 5 0 1 0 0 10 5 5 0 0 0 0-10z M12 11v2.5l1.5 1 M9 8.6 9.5 3h5l.5 5.6 M9 17.4l.5 3.6h5l.5-3.6',
  belt: 'M2 10h20v4H2z M10 9h4v6h-4z',
  ring: 'M12 9a6 6 0 1 0 0 12 6 6 0 0 0 0-12z M9.5 9 8 5h8l-1.5 4',
  pants: 'M6 3h12l1 18h-5l-2-11-2 11H5L6 3z',
  shoe: 'M3 16V8h5l2 3 8 2c2 .5 3 1.5 3 3H3z M3 16v3h18v-3',
  bag: 'M5 8h14l-1 13H6L5 8z M9 8V6a3 3 0 0 1 6 0v2',
  dress: 'M9 3h6l-1 5 5 13H5l5-13-1-5z',
  sweater: 'M8 3 3 6v13h3.5V10H8v11h8V10h1.5v9H21V6l-5-3c-.5 1.5-2 2.5-4 2.5S8.5 4.5 8 3z',
  fold: 'M3 7h18v4H3z M5 11v9h14v-9 M10 15h4',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 11v6 M12 7.6v.1',
  lock: 'M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  camera: 'M4 8.5h3.2l1.8-2.5h6l1.8 2.5H20v10.5H4z M12 16.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4',
  chat: 'M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 4v-4h0A1.5 1.5 0 0 1 4 14.5z M8.5 9.5h7 M8.5 12.5h4',
  // Etiquetas
  dumbbell: 'M6 7v10 M18 7v10 M3 10v4 M21 10v4 M6 12h12',
  calendar: 'M4 6h16v14H4z M4 10h16 M8 3v4 M16 3v4',
  home: 'M4 11 12 4l8 7 M6 10v10h12V10 M10 20v-5h4v5',
  briefcase: 'M4 8h16v11H4z M9 8V5h6v3 M4 13h16',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1.5 1.5 M17.5 17.5 19 19 M5 19l1.5-1.5 M17.5 6.5 19 5',
  star: 'M12 3l2.6 5.6 6 .7-4.4 4.1 1.2 6L12 16.5l-5.4 2.9 1.2-6-4.4-4.1 6-.7z',
  suitcase: 'M5 8h14v12H5z M9 8V5h6v3 M9 12v4 M15 12v4',
  tag: 'M3 12V4h8l10 10-8 8z M7.5 7.5v.1',
};

export const icon = (name, cls = 'icon') =>
  `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS[name] || ''}"/></svg>`;

// Átomo: foto de la prenda (o hueco con icono si no tiene).
export const thumb = item => item.image
  ? `<img src="/images/${esc(item.image)}" alt="" loading="lazy">`
  : `<span class="thumb-empty">${icon('hanger')}</span>`;

// Molécula: tarjeta de prenda con foto, nombre y categoría.
// Átomo: hasta dos círculos con los colores de la prenda (el nombre del color, al pasar por encima).
export const colorDots = item => {
  const parts = colorParts(item);
  return parts.length ? `<span class="dots" title="${esc(item.colors || '')}">${parts.map(p => `<i style="background:${p.hex}"></i>`).join('')}</span>` : '';
};

// Átomo: icono de una etiqueta (deporte, casa…). «Día a día» no se muestra: es lo normal.
export const tagBadges = item => {
  const tags = tagsOf(item).filter(t => t !== 'diario');
  return tags.length ? `<span class="tag-badges">${tags.map(t => `<span class="tag-badge" title="${esc(tagLabel(t))}">${icon(tagIcon(t))}<span class="sr-only">${esc(tagLabel(t))}</span></span>`).join('')}</span>` : '';
};

// Molécula: tarjeta de prenda con foto (y etiquetas encima), nombre, colores y categoría.
export const itemTile = (item, { selected = false } = {}) => `
  <button type="button" class="tile${selected ? ' is-selected' : ''}" data-id="${item.id}" aria-pressed="${selected}">
    <span class="tile-photo">${thumb(item)}${tagBadges(item)}${item.draft ? '<span class="draft-badge">Por completar</span>' : ''}</span>
    <span class="tile-name">${esc(item.name)}</span>
    <span class="tile-meta">${colorDots(item)}${esc(CATEGORIES[item.category] || item.category || 'Sin categoría')}${item.wears?.length ? ` · ${item.wears.length}×` : ''}</span>
  </button>`;

// Molécula: estado vacío con una acción opcional.
export const emptyState = (title, text, action = '') => `
  <div class="empty">
    <p class="empty-title">${esc(title)}</p>
    <p class="empty-text">${esc(text)}</p>
    ${action}
  </div>`;

// Organismo: flat lay, el look colocado en vertical como sobre una cama:
// arriba la parte de arriba (con el abrigo al lado), debajo el pantalón o falda, abajo el calzado y los accesorios a un lado.
const FLAT_ROWS = [['outer', 'mid', 'top', 'onepiece'], ['bottom'], ['shoes']];
export function flatLay(items, emptyText = '') {
  const list = items.filter(i => i?.image);
  if (!list.length) return emptyText ? `<p class="flat-lay-empty">${esc(emptyText)}</p>` : '';
  const img = i => `<img class="${/\.jpe?g$/i.test(i.image) ? 'blend' : ''}" src="/images/${esc(i.image)}" alt="${esc(i.name)}" onerror="this.remove()">`;
  const rows = FLAT_ROWS
    .map((groups, r) => [r, list.filter(i => groups.includes(GROUP[i.category]))])
    .filter(([, row]) => row.length)
    .map(([r, row]) => `<div class="flat-row flat-row-${r}">${row.map(img).join('')}</div>`).join('');
  const side = list.filter(i => GROUP[i.category] === 'accessory');
  return `<div class="flat-lay">
    <div class="flat-main">${rows}</div>
    ${side.length ? `<div class="flat-side">${side.map(img).join('')}</div>` : ''}
  </div>`;
}

// ---------- Inventario ----------
// Plantilla fija de huecos alrededor de la silueta: cada tipo de pieza tiene su sitio y un hueco vacío se ve vacío.
export const SLOTS = {
  head: ['Cabeza', 'cap'], eyes: ['Gafas', 'glasses'], outer: ['Abrigo', 'jacket'], mid: ['Jersey', 'sweater'], torso: ['Torso', 'tshirt'],
  neck: ['Cuello', 'scarf'], hands: ['Manos', 'glove'], wrist: ['Muñeca', 'watch'], ringL: ['Anillo', 'ring'],
  belt: ['Cinturón', 'belt'], ringR: ['Anillo', 'ring'], bag: ['Bolso', 'bag'], legs: ['Piernas', 'pants'],
  other: ['Otros', 'plus'], feet: ['Pies', 'shoe'], dress: ['Vestido', 'dress'],
};

// Reparte las prendas en sus huecos (dos anillos: izquierda y derecha; lo que no cabe va a «Otros»).
export function slotItems(items) {
  const by = {};
  for (const i of items.filter(Boolean)) {
    let s = SLOT[i.category] || 'other';
    if (s === 'ring') s = by.ringL ? 'ringR' : 'ringL';
    if (by[s]) s = 'other';
    if (!by[s]) by[s] = i;
  }
  return by;
}

const formalityText = f => `${f || 2} de 5 · ${['', 'muy casual', 'casual', 'arreglado', 'formal', 'muy formal'][f || 2]}`;

function slotHtml(slot, item) {
  const [label, ico] = SLOTS[slot];
  return item
    ? `<button type="button" class="slot slot-${slot} is-filled" data-slot="${slot}" data-id="${item.id}" aria-label="${esc(label)}: ${esc(item.name)}">
        <img class="${/\.jpe?g$/i.test(item.image || '') ? 'blend' : ''}" src="/images/${esc(item.image)}" alt="">
      </button>`
    : `<button type="button" class="slot slot-${slot}" data-slot="${slot}" aria-label="${esc(label)} (vacío)">
        ${icon(ico, 'icon slot-icon')}<span class="slot-label">${esc(label)}</span>
      </button>`;
}

export function inventory(items, { silhouette = '' } = {}) {
  const by = slotItems(items.filter(i => i?.image));
  const dress = by.dress;
  const slots = Object.keys(SLOTS).filter(s => s !== 'dress' && !(dress && ['torso', 'belt', 'legs'].includes(s)));
  return `<div class="inventory${dress ? ' has-dress' : ''}">
    ${silhouette ? `<img class="inv-body" src="${silhouette}" alt="">` : ''}
    ${slots.map(s => slotHtml(s, by[s])).join('')}
    ${dress ? slotHtml('dress', dress) : ''}
  </div>`;
}

// Ficha corta (al pasar por encima) y descripción completa (al tocar).
export const itemTip = item => `
  <b>${esc(item.name)}</b>
  <span>${esc([CATEGORIES[item.category], item.brand].filter(Boolean).join(' · '))}</span>
  ${item.colors || item.material ? `<span>${esc([item.colors, item.material].filter(Boolean).join(' · '))}</span>` : ''}
  <span>Formalidad ${formalityText(item.formality)}</span>`;

export const itemDetails = (item, { active = false } = {}) => {
  const specs = [
    ['Colores', item.colors], ['Estampado', item.pattern], ['Material', item.material], ['Marca', item.brand],
    ['Temporadas', (item.seasons || []).join(', ')], ['Formalidad', formalityText(item.formality)], ['Etiquetas', tagsOf(item).map(tagLabel).join(', ')],
    ['Puesta', item.wears?.length ? `${item.wears.length} ${item.wears.length === 1 ? 'vez' : 'veces'} · última el ${new Date(item.wears.at(-1)).toLocaleDateString('es')}` : ''],
  ].filter(([, v]) => v);
  return `<article class="item-detail${active ? ' is-active' : ''}" data-id="${item.id}">
    <span class="item-detail-photo">${thumb(item)}</span>
    <div>
      <h3>${esc(item.name)}</h3>
      <p class="muted small">${esc(CATEGORIES[item.category] || item.category)}</p>
      <dl class="item-specs">${specs.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${item.notes ? `<p class="small">${esc(item.notes)}</p>` : ''}
    </div>
  </article>`;
};

// Comportamiento del inventario dentro de `root`: ficha flotante al pasar por encima y aviso al tocar un hueco.
// onSelect(item, slotEl) para un hueco con prenda; onEmpty(slot) para un hueco vacío.
let tipEl = null;
export function attachInventory(root, getItem, { onSelect, onEmpty } = {}) {
  if (!tipEl) {
    tipEl = document.createElement('div');
    tipEl.className = 'slot-tip';
    tipEl.setAttribute('role', 'tooltip');
    document.body.append(tipEl);
  }
  const show = slotEl => {
    const item = getItem(slotEl.dataset.id);
    if (!item) return;
    tipEl.innerHTML = itemTip(item);
    tipEl.classList.add('show');
    const r = slotEl.getBoundingClientRect(), t = tipEl.getBoundingClientRect();
    const left = Math.min(window.innerWidth - t.width - 8, Math.max(8, r.left + r.width / 2 - t.width / 2));
    const top = r.top - t.height - 8 > 8 ? r.top - t.height - 8 : r.bottom + 8;
    tipEl.style.left = left + 'px';
    tipEl.style.top = top + 'px';
  };
  const hide = () => tipEl.classList.remove('show');
  root.addEventListener('mouseover', e => { const s = e.target.closest('.slot.is-filled'); if (s) show(s); });
  root.addEventListener('mouseout', e => { if (e.target.closest('.slot.is-filled')) hide(); });
  root.addEventListener('focusin', e => { const s = e.target.closest('.slot.is-filled'); if (s) show(s); });
  root.addEventListener('focusout', hide);
  root.addEventListener('click', e => {
    const s = e.target.closest('.slot');
    if (!s) return;
    hide();
    if (s.dataset.id) {
      s.closest('.inventory').querySelectorAll('.slot').forEach(x => x.classList.toggle('is-active', x === s));
      onSelect?.(getItem(s.dataset.id), s);
    } else onEmpty?.(s.dataset.slot);
  });
}
