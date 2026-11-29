// Armario: cuadrícula de prendas y ficha de cada prenda (foto, recorte, datos).
// Ofrece el servicio «wardrobe» para que otros módulos abran fichas o añadan herramientas a la ficha.
import { $, $$, esc, norm, toast, el, confirmTap, resetConfirm } from '/core/client/dom.js';
import { api } from '/core/client/api.js';
import { SEASONS, CATEGORIES, TAGS, tagsOf, tagLabel, tagIcon, categoryOptions } from '/core/client/catalog.js';
import { FAMILIES, familyIndex, familyOf, familiesOf, colorParts, lightness, dominantColor } from '/core/client/colors.js';
import { prepareFile, removeBackground, cleanSpecks } from '/core/client/images.js';
import { icon, itemTile, emptyState } from '/ui/components.js';
import { openBurst, draftsNotice } from './burst.js';

const FIELDS = ['name', 'category', 'formality', 'colors', 'pattern', 'material', 'brand', 'notes'];

// ---------- Uso: «me lo he puesto hoy» ----------
// item.wears: fechas (AAAA-MM-DD) en que te pusiste la prenda, sin repetir día.
const today = () => new Date().toLocaleDateString('sv');
const lastWorn = item => (item.wears?.length ? item.wears[item.wears.length - 1] : null);
const daysSince = date => Math.round((new Date(today()) - new Date(date)) / 86400000);

function usageText(item) {
  const n = item.wears?.length || 0;
  if (!n) return 'Aún no has marcado ningún día con esta prenda.';
  const d = daysSince(lastWorn(item));
  const when = d === 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`;
  return `Te la has puesto ${n} ${n === 1 ? 'vez' : 'veces'}; la última, ${when}.`;
}

async function setWorn(items, on, date = today()) {
  for (const item of items) {
    const wears = new Set(item.wears || []);
    if (on) wears.add(date); else wears.delete(date);
    Object.assign(item, await api('PUT', '/api/items/' + item.id, { wears: [...wears].sort() }));
  }
  app.emit('items:changed');
}

// Orden de la cuadrícula.
const SORTS = {
  recent: ['Más recientes', () => 0],
  color: ['Por color', (a, b) => familyIndex(familyOf(a)) - familyIndex(familyOf(b)) || lightness(colorParts(b)[0]?.hex) - lightness(colorParts(a)[0]?.hex)],
  type: ['Por tipo', (a, b) => Object.keys(CATEGORIES).indexOf(a.category) - Object.keys(CATEGORIES).indexOf(b.category)],
  most: ['Más puestas', (a, b) => (b.wears?.length || 0) - (a.wears?.length || 0)],
  least: ['Menos puestas', (a, b) => (a.wears?.length || 0) - (b.wears?.length || 0) || (lastWorn(a) || '').localeCompare(lastWorn(b) || '')],
};
let colorFilter = null;
let tagFilter = null;
let formTags = new Set(); // etiquetas de la ficha abierta

let app, view, sheet, form;
let editing = null;      // prenda abierta (null = nueva)
let pendingImage = null; // foto nueva aún sin guardar (dataURL)
let extras = {};         // datos que añaden otros módulos (p. ej. puntos de ajuste del probador)
const tools = [];
const formListeners = new Map();

// Lo que ve una herramienta de la ficha.
const formApi = {
  category: () => form.elements.category.value,
  imageSrc: () => pendingImage || (editing?.image ? '/images/' + editing.image : null),
  get: key => extras[key],
  set: (key, value) => { extras[key] = value; },
  on(event, fn) {
    if (!formListeners.has(event)) formListeners.set(event, []);
    formListeners.get(event).push(fn);
  },
};
const emitForm = (event, data) => (formListeners.get(event) || []).forEach(fn => fn(data));

let draftFilter = false; // solo las prendas «por completar»

function renderGrid() {
  const q = norm($('#wardrobe-search').value);
  const cat = $('#wardrobe-cat').value;
  const items = app.state.items;
  const list = items.filter(i =>
    (!draftFilter || i.draft) &&
    (!cat || i.category === cat) &&
    (!colorFilter || familiesOf(i).includes(colorFilter)) &&
    (!tagFilter || tagsOf(i).includes(tagFilter)) &&
    (!q || norm([i.name, i.colors, i.brand, i.material, i.pattern, i.notes].join(' ')).includes(q)))
    .sort(SORTS[$('#wardrobe-sort').value][1]);
  // Muestras de color: solo las familias que hay en tu armario.
  const present = new Set(items.flatMap(familiesOf));
  $('#wardrobe-colors').innerHTML = FAMILIES.filter(([f]) => present.has(f)).map(([f, label, hex]) =>
    `<button type="button" class="color-chip" data-color="${f}" aria-pressed="${colorFilter === f}" title="${label}">
      <span class="swatch" style="background:${hex}"></span>${label}</button>`).join('');
  $('#wardrobe-colors').hidden = present.size < 2 && !colorFilter;
  // Etiquetas: solo las que usas.
  const usedTags = [...new Set(items.flatMap(tagsOf))];
  $('#wardrobe-tags').innerHTML = usedTags.map(t =>
    `<button type="button" class="tag-chip" data-tag="${esc(t)}" aria-pressed="${tagFilter === t}">${icon(tagIcon(t))}${esc(tagLabel(t))}</button>`).join('');
  $('#wardrobe-tags').hidden = !usedTags.length;
  $('#wardrobe-drafts').innerHTML = draftsNotice(app);
  if (draftFilter && !items.some(i => i.draft)) draftFilter = false;
  $('#wardrobe-drafts [data-drafts]')?.setAttribute('aria-pressed', draftFilter);
  $('#wardrobe-toolbar').hidden = !items.length;
  $('#wardrobe-count').textContent = items.length ? `${list.length} de ${items.length} prendas` : '';
  $('#wardrobe-grid').innerHTML = items.length
    ? list.map(i => itemTile(i)).join('') || '<p class="muted">Ninguna prenda coincide con la búsqueda.</p>'
    : emptyState('Tu armario está vacío', 'Añade tu primera prenda con una foto. Funciona mejor recortada y sobre fondo liso.',
      `<button type="button" class="btn btn-primary" data-add>${icon('plus')}Añadir prenda</button>`);
}

// Etiquetas sugeridas más las propias que ya uses en el armario.
function renderTagEditor() {
  const all = [...new Set([...Object.keys(TAGS), ...app.state.items.flatMap(tagsOf), ...formTags])];
  $('#tag-editor').innerHTML = all.map(t =>
    `<button type="button" class="tag-chip" data-tag="${esc(t)}" aria-pressed="${formTags.has(t)}">${icon(tagIcon(t))}${esc(tagLabel(t))}</button>`).join('');
}

function renderWear() {
  $('#wear-row').hidden = !editing;
  if (!editing) return;
  const wornToday = editing.wears?.includes(today());
  $('#wear-text').textContent = usageText(editing);
  $('#btn-wear').textContent = wornToday ? 'Quitar el de hoy' : 'Me lo he puesto hoy';
  $('#btn-wear').classList.toggle('btn-primary', !wornToday);
}

function setPreview(src) {
  const img = $('#item-preview');
  if (src) img.src = src; else img.removeAttribute('src');
  $('#item-photo-box').classList.toggle('has-photo', !!src);
  $('#btn-cutout').disabled = $('#btn-clean').disabled = $('#btn-auto-cut').disabled = !src;
}

function openItem(item = null) {
  editing = item;
  pendingImage = null;
  extras = { anchors: item?.anchors || null };
  form.reset();
  $('#item-title').textContent = item ? 'Editar prenda' : 'Nueva prenda';
  $('#btn-delete').hidden = !item;
  resetConfirm($('#btn-delete'));
  setPreview(item?.image ? '/images/' + item.image : null);
  if (item) {
    for (const key of FIELDS) form.elements[key].value = item[key] ?? '';
    $$('[name=seasons]', form).forEach(cb => { cb.checked = (item.seasons || []).includes(cb.value); });
  }
  formTags = new Set(tagsOf(item || {}));
  renderTagEditor();
  renderWear();
  emitForm('open', item);
  sheet.showModal();
}

// Cualquier cambio de foto invalida lo que dependa de sus coordenadas (p. ej. los puntos de ajuste).
function imageChanged(src) {
  pendingImage = src;
  setPreview(src);
  emitForm('image');
}

async function usePhoto(file) {
  try {
    const { dataUrl, name } = await prepareFile(file);
    imageChanged(dataUrl);
    if (!form.elements.name.value && name && !/^image\./.test(name)) form.elements.name.value = name.replace(/\.[^.]+$/, '').replace(/[-_]/g, ' ');
  } catch (e) {
    toast(e.message || 'No se pudo abrir la foto: prueba con JPG o PNG');
  }
}

async function withButton(btn, fn) {
  btn.disabled = true;
  try { await fn(); } finally { btn.disabled = false; }
}

async function submit(e) {
  e.preventDefault();
  const data = Object.fromEntries(FIELDS.map(k => [k, form.elements[k].value.trim()]));
  data.formality = Number(data.formality) || 2;
  data.seasons = $$('[name=seasons]:checked', form).map(cb => cb.value);
  data.tags = [...formTags];
  data.draft = false; // guardada a mano: ya no está «por completar»
  if (pendingImage) {
    data.image = pendingImage;
    data.swatch = await dominantColor(pendingImage).catch(() => null);
  }
  Object.assign(data, extras);
  emitForm('save', data);
  try {
    if (editing) Object.assign(editing, await api('PUT', '/api/items/' + editing.id, data));
    else app.state.items.unshift(await api('POST', '/api/items', data));
    sheet.close();
    app.emit('items:changed');
    toast('Prenda guardada');
  } catch (err) { toast(err.message); }
}

async function remove() {
  if (!editing || !confirmTap($('#btn-delete'), 'Toca otra vez para eliminar')) return;
  await api('DELETE', '/api/items/' + editing.id);
  app.state.items = app.state.items.filter(i => i !== editing);
  app.emit('item:deleted', editing.id);
  sheet.close();
  app.emit('items:changed');
  toast('Prenda eliminada');
}

function buildSheet() {
  sheet = el(`<dialog class="sheet" id="item-sheet" aria-labelledby="item-title">
    <form id="item-form" method="dialog">
      <header class="sheet-head">
        <h2 id="item-title">Nueva prenda</h2>
        <button type="button" class="btn btn-plain" data-close>Cancelar</button>
      </header>
      <div class="sheet-body stack">
        <div class="photo-block">
          <div class="photo-box" id="item-photo-box">
            <img id="item-preview" alt="">
            <span class="photo-box-empty">Sin foto</span>
          </div>
          <div class="photo-tools">
            <label class="btn btn-primary">Elegir foto<input id="item-photo" type="file" accept="image/*,.heic" hidden></label>
            <p class="muted small">o pega una imagen con ⌘V, por ejemplo con «Copiar sujeto» en Fotos.</p>
            <button type="button" class="btn" id="btn-auto-cut" disabled hidden>Recortar automáticamente</button>
            <button type="button" class="btn" id="btn-cutout" disabled>Quitar fondo liso</button>
            <button type="button" class="btn" id="btn-clean" disabled>Limpiar restos sueltos</button>
            <div class="form-tools" id="form-tools"></div>
          </div>
        </div>
        <div class="wear-row" id="wear-row">
          <p class="small" id="wear-text"></p>
          <button type="button" class="btn btn-sm" id="btn-wear">Me lo he puesto hoy</button>
        </div>
        <details class="photo-guide">
          <summary>Cómo hacer la foto ideal</summary>
          <ol>
            <li><b>Fondo liso y que contraste:</b> sábana o pared blanca para ropa oscura, tela oscura para ropa clara. Nada más en la foto: ni pies, ni muebles, ni otras prendas.</li>
            <li><b>Prenda plana y ordenada:</b> sin arrugas, con botones y cremalleras cerrados. Pantalones con las perneras rectas y paralelas; partes de arriba con las mangas algo separadas del cuerpo; zapatos, el par junto.</li>
            <li><b>Cámara desde arriba:</b> el móvil paralelo al suelo y justo encima. La prenda entera, sin cortar, ocupando casi toda la foto.</li>
            <li><b>Buena luz:</b> luz natural, sin flash y sin tu sombra encima.</li>
            <li><b>Recorte:</b> en Fotos, clic derecho → «Copiar sujeto» y pega aquí con ⌘V. Si quedan restos, «Limpiar restos sueltos».</li>
          </ol>
        </details>
        <label class="field"><span>Nombre</span><input class="input" name="name" required></label>
        <div class="fields">
          <label class="field"><span>Categoría</span><select class="select" name="category">${categoryOptions()}</select></label>
          <label class="field"><span>Formalidad (1 casual · 5 formal)</span><input class="input" name="formality" type="number" min="1" max="5" value="2"></label>
        </div>
        <div class="field">
          <span>Etiquetas</span>
          <div class="tag-editor" id="tag-editor" role="group" aria-label="Etiquetas"></div>
          <input class="input" id="tag-new" placeholder="Otra etiqueta y Enter (p. ej. montaña)" aria-label="Nueva etiqueta">
        </div>
        <div class="fields">
          <label class="field"><span>Colores</span><input class="input" name="colors" placeholder="p. ej. azul marino, blanco"></label>
          <label class="field"><span>Estampado</span><input class="input" name="pattern" placeholder="liso, rayas, cuadros…"></label>
        </div>
        <div class="fields">
          <label class="field"><span>Material</span><input class="input" name="material"></label>
          <label class="field"><span>Marca</span><input class="input" name="brand"></label>
        </div>
        <fieldset class="seasons">
          <legend class="small muted">Temporadas</legend>
          ${SEASONS.map(s => `<label class="check"><input type="checkbox" name="seasons" value="${s}">${s[0].toUpperCase() + s.slice(1)}</label>`).join('')}
        </fieldset>
        <label class="field"><span>Notas</span><textarea class="textarea" name="notes" rows="2"></textarea></label>
      </div>
      <footer class="sheet-foot">
        <button type="button" class="btn btn-danger" id="btn-delete">Eliminar</button>
        <span class="spacer"></span>
        <button type="submit" class="btn btn-primary">Guardar</button>
      </footer>
    </form>
  </dialog>`);
  document.body.append(sheet);
  form = $('#item-form');

  form.addEventListener('submit', submit);
  $('[data-close]', sheet).addEventListener('click', () => sheet.close());
  $('#btn-delete').addEventListener('click', remove);
  $('#tag-editor').addEventListener('click', e => {
    const t = e.target.closest('[data-tag]')?.dataset.tag;
    if (!t) return;
    if (formTags.has(t)) formTags.delete(t); else formTags.add(t);
    renderTagEditor();
  });
  $('#tag-new').addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const t = norm(e.target.value).trim().replace(/\s+/g, ' ');
    if (t) { formTags.add(t); renderTagEditor(); }
    e.target.value = '';
  });
  $('#btn-wear').addEventListener('click', async () => {
    const on = !editing.wears?.includes(today());
    await setWorn([editing], on);
    renderWear();
    toast(on ? 'Apuntado: te lo has puesto hoy' : 'Quitado el día de hoy');
  });
  $('#item-photo').addEventListener('change', e => { if (e.target.files[0]) usePhoto(e.target.files[0]); e.target.value = ''; });
  form.elements.category.addEventListener('change', () => emitForm('category'));
  $('#btn-cutout').addEventListener('click', e => withButton(e.currentTarget, async () => {
    try {
      imageChanged(await removeBackground(formApi.imageSrc()));
      toast('Fondo quitado');
    } catch { toast('No se pudo recortar la imagen'); }
  }));
  // Recorte con Vision en el Mac (como «Copiar sujeto»): funciona con fondos no lisos, sábanas, suelos…
  $('#btn-auto-cut').addEventListener('click', e => withButton(e.currentTarget, async () => {
    toast('Recortando… la primera vez tarda un poco más');
    try {
      const blob = await (await fetch(formApi.imageSrc())).blob();
      const r = await fetch('/api/cutout', { method: 'POST', body: blob });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'No se pudo recortar la foto');
      const png = await r.blob();
      imageChanged(await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(png); }));
      toast('Prenda recortada. Pulsa Guardar para conservarla');
    } catch (err) { toast(err.message); }
  }));
  $('#btn-clean').addEventListener('click', e => withButton(e.currentTarget, async () => {
    try {
      const result = await cleanSpecks(formApi.imageSrc());
      if (!result) toast('Esta foto no tiene fondo transparente: quita el fondo primero');
      else if (!result.removed) toast('No había restos sueltos');
      else {
        imageChanged(result.dataUrl);
        toast(`Restos eliminados (${result.removed}). Pulsa Guardar para conservarlo`);
      }
    } catch { toast('No se pudo limpiar la imagen'); }
  }));
  // Pegar una imagen (p. ej. «Copiar sujeto» de Fotos) mientras la ficha está abierta.
  document.addEventListener('paste', e => {
    if (!sheet.open) return;
    const file = [...e.clipboardData.files].find(f => f.type.startsWith('image/'));
    if (!file) return;
    e.preventDefault();
    usePhoto(file);
    toast('Imagen pegada');
  });
}

export default {
  setup(a) {
    app = a;
    buildSheet();
    // El recorte automático solo existe si el servidor corre en un Mac.
    fetch('/api/cutout').then(r => r.json()).then(j => { $('#btn-auto-cut').hidden = !j.available; }).catch(() => {});
    app.provide('wardrobe', {
      open: openItem,
      // Apunta (o quita) un día de uso en varias prendas a la vez, p. ej. un look entero.
      setWorn,
      usageText,
      // tool.mount(contenedor, formApi): se monta una vez dentro de la ficha.
      addFormTool(tool) {
        tools.push(tool);
        tool.mount($('#form-tools'), formApi);
      },
    });
    app.on('items:changed', () => view && renderGrid());
    // Las prendas guardadas antes de existir el color automático lo calculan una vez, en segundo plano.
    (async () => {
      for (const item of app.state.items.filter(i => i.image && !i.swatch)) {
        const swatch = await dominantColor('/images/' + item.image).catch(() => null);
        if (swatch) Object.assign(item, await api('PUT', '/api/items/' + item.id, { swatch }));
      }
      app.emit('items:changed');
    })();
  },

  mount(v) {
    view = v;
    v.actions.append(el(`<button type="button" class="btn" data-burst-open>${icon('camera')}Fotos en ráfaga</button>`));
    v.actions.append(el(`<button type="button" class="btn btn-primary" data-add>${icon('plus')}Añadir prenda</button>`));
    v.actions.querySelector('[data-burst-open]').addEventListener('click', () => openBurst(app));
    v.body.innerHTML = `
      <div id="wardrobe-drafts"></div>
      <div class="toolbar" id="wardrobe-toolbar">
        <label class="search">${icon('search')}<input id="wardrobe-search" class="input" type="search" placeholder="Buscar por nombre, color, marca…" aria-label="Buscar prendas"></label>
        <select id="wardrobe-cat" class="select" aria-label="Categoría"><option value="">Todas las categorías</option>${categoryOptions()}</select>
        <select id="wardrobe-sort" class="select" aria-label="Ordenar">${Object.entries(SORTS).map(([k, [label]]) => `<option value="${k}">${label}</option>`).join('')}</select>
        <span id="wardrobe-count" class="muted small tabular"></span>
      </div>
      <div class="color-chips" id="wardrobe-colors" role="group" aria-label="Filtrar por color"></div>
      <div class="tag-chips" id="wardrobe-tags" role="group" aria-label="Filtrar por etiqueta"></div>
      <div id="wardrobe-grid" class="grid"></div>`;
    $('#wardrobe-search').addEventListener('input', renderGrid);
    $('#wardrobe-drafts').addEventListener('click', e => {
      if (e.target.closest('[data-drafts]')) { draftFilter = !draftFilter; renderGrid(); }
      if (e.target.closest('[data-drafts-ask]')) app.use('stylist')?.ask('Completa las prendas por completar: mira sus fotos y rellena sus fichas.');
    });
    $('#wardrobe-cat').addEventListener('change', renderGrid);
    $('#wardrobe-sort').addEventListener('change', renderGrid);
    $('#wardrobe-tags').addEventListener('click', e => {
      const chip = e.target.closest('[data-tag]');
      if (!chip) return;
      tagFilter = tagFilter === chip.dataset.tag ? null : chip.dataset.tag;
      renderGrid();
    });
    $('#wardrobe-colors').addEventListener('click', e => {
      const chip = e.target.closest('[data-color]');
      if (!chip) return;
      colorFilter = colorFilter === chip.dataset.color ? null : chip.dataset.color;
      renderGrid();
    });
    v.el.addEventListener('click', e => {
      if (e.target.closest('[data-add]')) return openItem();
      const tile = e.target.closest('.tile');
      if (tile) openItem(app.item(tile.dataset.id));
    });
    renderGrid();
  },
};
