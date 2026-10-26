// Probador: maniquí 2D con tus medidas, prendas como capas que se arrastran, estiran y deforman.
// Ofrece el servicio «tryon» (abrir el probador con unas prendas o un look) y añade «Marcar puntos» a la ficha de prenda.
import { $, $$, esc, toast } from '/core/client/dom.js';
import { api } from '/core/client/api.js';
import { GROUP, categoryOptions, slotCategories } from '/core/client/catalog.js';
import { thumb, flatLay, inventory, attachInventory, itemDetails, SLOTS } from '/ui/components.js';
import {
  VB_W, VB_H, MESH_COLS, MESH_ROWS, ANCHOR_SETS, setBody, itemAnchors, anchorSetFor, mls, defaultPlacement, autoFitLayer,
} from './fitting.js';
import { anchorTool, openEditor } from './anchor-editor.js';

let app;
let mounted = false;
// Vistas: «inventory» (huecos por pieza, por defecto), «flat» (flat lay) o «mannequin» (sobre el maniquí).
// flat = cualquier vista que no es el maniquí. slotFilter: hueco vacío tocado (filtra la lista de prendas).
const tryon = { lookId: null, layers: [], selected: null, view: 'inventory', flat: true, warp: false, slotFilter: null, detailId: null };
const Z = { bottom: 10, shoes: 15, onepiece: 20, top: 30, mid: 35, outer: 40, accessory: 50 };

const fitLayer = l => {
  const item = app.item(l.itemId);
  return autoFitLayer(l, item, getImg('/images/' + item.image));
};

function addLayer(item, place = null) {
  const g = GROUP[item.category];
  // Una prenda por hueco: un vestido sustituye a arriba+abajo y viceversa.
  const clashes = { top: ['top', 'onepiece'], bottom: ['bottom', 'onepiece'], onepiece: ['top', 'bottom', 'onepiece'], mid: ['mid'], outer: ['outer'], shoes: ['shoes'] }[g] || [];
  tryon.layers = tryon.layers.filter(l => !clashes.includes(GROUP[app.item(l.itemId)?.category]));
  const layer = { itemId: item.id, z: Z[g] ?? 30, ...defaultPlacement(item), ...place };
  tryon.layers.push(layer);
  tryon.selected = item.id;
  // Las prendas nuevas se ajustan solas al cuerpo en cuanto carga su foto.
  if (!place && item.image) {
    const img = getImg('/images/' + item.image);
    if (img.complete && img.naturalWidth) fitLayer(layer);
    else img.addEventListener('load', () => { fitLayer(layer); renderTryonLayers(); }, { once: true });
  }
}

function toggleLayer(id) {
  if (tryon.layers.some(l => l.itemId === id)) {
    tryon.layers = tryon.layers.filter(l => l.itemId !== id);
    if (tryon.selected === id) tryon.selected = null;
  } else {
    const item = app.item(id);
    if (!item.image) toast('Esta prenda no tiene foto: añádele una para verla en el probador');
    addLayer(item);
  }
  renderTryon();
}

function openTryon(itemIds, look = null) {
  tryon.lookId = look?.id || null;
  tryon.layers = [];
  tryon.selected = null;
  itemIds.map(id => app.item(id)).filter(Boolean).forEach(item => addLayer(item, look?.layout?.[item.id]));
  tryon.selected = null;
  $('#tryon-name').value = look?.name || '';
  app.show('tryon');
}

// Cada prenda se dibuja en un <canvas>: así se puede estirar (ancho/alto) y deformar.
const steps = n => Array.from({ length: n + 1 }, (_, i) => i / n);
const FIT_COLS = steps(10), FIT_ROWS = steps(14); // rejilla fina para la deformación por puntos
const imgCache = {};

function getImg(src) {
  if (!imgCache[src]) {
    const img = new Image();
    img.onload = () => renderTryonLayers();
    img.src = src;
    imgCache[src] = img;
  }
  return imgCache[src];
}

// Puntos de la rejilla en unidades del dibujo, con la deformación aplicada, y su caja envolvente.
function layerGeom(l, img) {
  // Puntos de la foto: los que guarda la capa (automáticos o marcados); los looks antiguos usan los de la prenda.
  const anchors = l.fit && (l.fit.src || itemAnchors(app.item(l.itemId)));
  let cols = MESH_COLS, rows = MESH_ROWS, W = l.w, H = 0;
  const pts = [];
  if (anchors) {
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const keys = Object.keys(anchors).filter(k => l.fit.dst[k]);
    const src = keys.map(k => [anchors[k][0] * iw, anchors[k][1] * ih]);
    const dst = keys.map(k => l.fit.dst[k]);
    cols = FIT_COLS;
    rows = FIT_ROWS;
    rows.forEach(v => cols.forEach(u => {
      const [x, y] = mls(src, dst, [u * iw, v * ih]);
      pts.push({ u, v, x, y });
    }));
  } else {
    H = W * (img.naturalHeight / img.naturalWidth) * (l.sy || 1);
    rows.forEach((v, r) => cols.forEach((u, c) => {
      const [dx, dy] = l.mesh?.[r * cols.length + c] || [0, 0];
      pts.push({ u, v, x: l.x - W / 2 + (u + dx) * W, y: l.y + (v + dy) * H });
    }));
  }
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  return { cols, rows, W, H, pts, minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

// Dibuja el triángulo de imagen s0-s1-s2 sobre el triángulo d0-d1-d2 (transformación afín + recorte).
function drawTriangle(ctx, img, s, d) {
  const [[x0, y0], [x1, y1], [x2, y2]] = s;
  const det = x0 * (y1 - y2) + x1 * (y2 - y0) + x2 * (y0 - y1);
  if (!det) return;
  const solve = k => [
    (d[0][k] * (y1 - y2) + d[1][k] * (y2 - y0) + d[2][k] * (y0 - y1)) / det,
    (d[0][k] * (x2 - x1) + d[1][k] * (x0 - x2) + d[2][k] * (x1 - x0)) / det,
    (d[0][k] * (x1 * y2 - x2 * y1) + d[1][k] * (x2 * y0 - x0 * y2) + d[2][k] * (x0 * y1 - x1 * y0)) / det,
  ];
  const [a, c, e] = solve(0);
  const [b, dd, f] = solve(1);
  // El recorte se agranda 1px hacia fuera para que no se vean costuras entre triángulos.
  const cx = (d[0][0] + d[1][0] + d[2][0]) / 3, cy = (d[0][1] + d[1][1] + d[2][1]) / 3;
  ctx.save();
  ctx.beginPath();
  d.forEach(([x, y], i) => {
    const len = Math.hypot(x - cx, y - cy) || 1;
    const px = x + (x - cx) / len, py = y + (y - cy) / len;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  });
  ctx.closePath();
  ctx.clip();
  ctx.setTransform(a, b, c, dd, e, f);
  // Solo se pinta el trozo de foto que cubre el triángulo (mucho más rápido que la foto entera).
  const sx = Math.max(0, Math.floor(Math.min(x0, x1, x2)) - 2), sy = Math.max(0, Math.floor(Math.min(y0, y1, y2)) - 2);
  const sw = Math.min(img.naturalWidth, Math.ceil(Math.max(x0, x1, x2)) + 2) - sx;
  const sh = Math.min(img.naturalHeight, Math.ceil(Math.max(y0, y1, y2)) + 2) - sy;
  if (sw > 0 && sh > 0) ctx.drawImage(img, sx, sy, sw, sh, sx, sy, sw, sh);
  ctx.restore();
}

function drawLayer(canvas, l, img) {
  const g = layerGeom(l, img);
  const k = (stage.clientWidth / VB_W) * (window.devicePixelRatio || 1);
  canvas.width = Math.max(1, Math.min(4096, Math.ceil((g.maxX - g.minX) * k)));
  canvas.height = Math.max(1, Math.min(4096, Math.ceil((g.maxY - g.minY) * k)));
  Object.assign(canvas.style, {
    left: (g.minX / VB_W) * 100 + '%', top: (g.minY / VB_H) * 100 + '%',
    width: ((g.maxX - g.minX) / VB_W) * 100 + '%', height: ((g.maxY - g.minY) / VB_H) * 100 + '%',
  });
  const ctx = canvas.getContext('2d');
  if (!l.mesh && !l.fit) return ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const iw = img.naturalWidth, ih = img.naturalHeight, n = g.cols.length;
  const src = p => [p.u * iw, p.v * ih];
  const dst = p => [(p.x - g.minX) * k, (p.y - g.minY) * k];
  for (let r = 0; r < g.rows.length - 1; r++) for (let c = 0; c < n - 1; c++) {
    const p00 = g.pts[r * n + c], p01 = g.pts[r * n + c + 1], p10 = g.pts[(r + 1) * n + c], p11 = g.pts[(r + 1) * n + c + 1];
    drawTriangle(ctx, img, [src(p00), src(p01), src(p11)], [dst(p00), dst(p01), dst(p11)]);
    drawTriangle(ctx, img, [src(p00), src(p11), src(p10)], [dst(p00), dst(p11), dst(p10)]);
  }
}

function addHandle(parent, x, y, data, title = '') {
  const h = document.createElement('div');
  h.className = 'handle';
  Object.assign(h.dataset, data);
  if (title) h.title = title;
  h.style.left = (x / VB_W) * 100 + '%';
  h.style.top = (y / VB_H) * 100 + '%';
  parent.append(h);
}

function renderTryonLayers() {
  const isJpg = item => /\.jpe?g$/i.test(item.image || '');
  const layers = $('#layers');
  layers.innerHTML = '';
  for (const l of tryon.layers) {
    const item = app.item(l.itemId);
    if (!item?.image) continue;
    const img = getImg('/images/' + item.image);
    if (!img.complete || !img.naturalWidth) continue; // se dibuja al terminar de cargar
    const canvas = document.createElement('canvas');
    canvas.className = `layer${isJpg(item) ? ' blend' : ''}${l.itemId === tryon.selected ? ' selected' : ''}`;
    canvas.dataset.id = l.itemId;
    canvas.style.zIndex = l.z;
    canvas.setAttribute('aria-label', item.name);
    layers.append(canvas);
    drawLayer(canvas, l, img);
    if (tryon.warp && l.itemId === tryon.selected) {
      // Con puntos marcados se mueven esos mismos puntos; si no, la rejilla de 12 puntos.
      const set = l.fit && (l.fit.src ? l.fit.set : itemAnchors(item) && item.anchors.set);
      if (set) {
        const labels = Object.fromEntries(ANCHOR_SETS[set]);
        Object.entries(l.fit.dst).forEach(([key, [x, y]]) => addHandle(layers, x, y, { anchor: key }, labels[key]));
      } else {
        layerGeom(l, img).pts.forEach((p, i) => addHandle(layers, p.x, p.y, { i }));
      }
    }
  }

  const worn = tryon.layers.map(l => app.item(l.itemId)).filter(Boolean);
  $('#flatlay').innerHTML = tryon.view === 'inventory'
    ? inventory(worn, { silhouette: app.use('body').current()?.url })
    : flatLay(worn, 'Elige prendas a la derecha para montar el look.');
  if (tryon.view === 'inventory' && tryon.detailId) $(`#flatlay .slot[data-id="${tryon.detailId}"]`)?.classList.add('is-active');
  $('#tryon-details').innerHTML = tryon.flat && worn.length
    ? `<h2>Prendas del look</h2>${worn.map(i => itemDetails(i, { active: i.id === tryon.detailId })).join('')}`
    : '';
  renderTryonLayersControls();
}

function renderTryon() {
  $('#mannequin').innerHTML = app.use('body').svg();
  const cat = $('#tryon-cat').value;
  const worn = new Set(tryon.layers.map(l => l.itemId));
  const fits = tryon.slotFilter ? slotCategories(tryon.slotFilter) : null;
  $('#tryon-slot-filter').hidden = !fits;
  if (fits) $('#tryon-slot-filter span').textContent = `Prendas para el hueco «${SLOTS[tryon.slotFilter][0]}»`;
  $('#tryon-items').innerHTML = app.state.items.filter(i => (!cat || i.category === cat) && (!fits || fits.includes(i.category))).map(i =>
    `<button class="${worn.has(i.id) ? 'on' : ''}" data-id="${i.id}" title="${esc(i.name)}">${thumb(i)}</button>`
  ).join('') || `<p class="muted">${fits ? 'Aún no tienes prendas para este hueco. Añádelas en el Armario.' : 'Añade prendas en el Armario.'}</p>`;
  $('#tryon-look').innerHTML = '<option value="">Cargar un look guardado…</option>' +
    app.state.looks.map(l => `<option value="${l.id}"${l.id === tryon.lookId ? ' selected' : ''}>${esc(l.name)}</option>`).join('');
  $('#stage').classList.toggle('flat', tryon.flat);
  $$('#tryon-views button').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === tryon.view));
  $('#stage').classList.toggle('inventory', tryon.view === 'inventory');
  renderTryonLayers();
}

// Arrastrar capas, mover puntos de deformación y redimensionar.
let stage;
let drag = null;
let frame = 0;
const unitsPerPx = () => VB_W / stage.clientWidth;
const selectedLayer = () => tryon.layers.find(l => l.itemId === tryon.selected);
const redraw = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; renderTryonLayers(); }); };
const copyDst = dst => Object.fromEntries(Object.entries(dst).map(([k, p]) => [k, [...p]]));

// Con puntos marcados, ancho y alto escalan esos puntos (desde el centro y desde arriba).
const fitPoints = l => Object.values(l.fit.dst);
const fitWidth = l => Math.max(...fitPoints(l).map(p => p[0])) - Math.min(...fitPoints(l).map(p => p[0]));

function scaleFit(l, fx, fy) {
  const pts = fitPoints(l);
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const top = Math.min(...pts.map(p => p[1]));
  for (const p of pts) { p[0] = cx + (p[0] - cx) * fx; p[1] = top + (p[1] - top) * fy; }
  redraw();
}

function renderTryonLayersControls() {
  const sel = selectedLayer();
  // Sin prenda seleccionada se ve una indicación en lugar de los controles; en el flat lay no hay nada que ajustar.
  $('#layer-controls').classList.toggle('off', !sel);
  $('#layer-controls').hidden = tryon.flat;
  $('#layer-warp').classList.toggle('btn-primary', !!tryon.warp);
  $('#layer-warp').textContent = tryon.warp ? 'Terminar de deformar' : 'Deformar';
  const selItem = sel && app.item(sel.itemId);
  $('#layer-points').hidden = !selItem?.image || !anchorSetFor(selItem.category);
  $('#layer-points').textContent = sel?.fit?.auto ? 'Revisar puntos automáticos' : 'Editar puntos de la prenda';
  if (!sel) return;
  // No se tocan los controles mientras se están arrastrando.
  const size = $('#layer-size'), height = $('#layer-height');
  if (document.activeElement !== size) size.value = Math.round(sel.fit ? fitWidth(sel) : sel.w);
  if (document.activeElement !== height) height.value = height.dataset.prev = sel.fit ? 100 : Math.round((sel.sy || 1) * 100);
}

function resizeLayer(l, w) {
  l.w = Math.min(420, Math.max(30, w));
  renderTryonLayers();
}

function bind() {
  stage = $('#stage');
  $('#tryon-cat').addEventListener('change', renderTryon);
  $('#tryon-items').addEventListener('click', e => {
    const btn = e.target.closest('button[data-id]');
    if (btn) toggleLayer(btn.dataset.id);
  });
  $('#tryon-look').addEventListener('change', e => {
    const look = app.state.looks.find(l => l.id === e.target.value);
    if (look) openTryon(look.itemIds, look);
  });
  $('#tryon-views').addEventListener('click', e => {
    const view = e.target.closest('button')?.dataset.view;
    if (!view) return;
    Object.assign(tryon, { view, flat: view !== 'mannequin', warp: false });
    renderTryon();
  });
  // Inventario: al tocar una prenda se resalta su descripción; al tocar un hueco vacío, la lista muestra lo que cabe en él.
  attachInventory($('#flatlay'), id => app.item(id), {
    onSelect: item => {
      tryon.detailId = item.id;
      renderTryonLayers();
      $(`#tryon-details .item-detail[data-id="${item.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    },
    onEmpty: slot => {
      tryon.slotFilter = slot;
      $('#tryon-cat').value = '';
      renderTryon();
    },
  });
  $('#tryon-slot-filter button').addEventListener('click', () => { tryon.slotFilter = null; renderTryon(); });
  $('#tryon-wear').addEventListener('click', async () => {
    const items = tryon.layers.map(l => app.item(l.itemId)).filter(Boolean);
    if (!items.length) return toast('Ponte alguna prenda primero');
    await app.use('wardrobe').setWorn(items, true);
    toast(`Apuntado: hoy llevas ${items.length} ${items.length === 1 ? 'prenda' : 'prendas'}`);
  });
  $('#tryon-clear').addEventListener('click', () => {
    Object.assign(tryon, { lookId: null, layers: [], selected: null, detailId: null, slotFilter: null });
    $('#tryon-name').value = '';
    renderTryon();
  });
  stage.addEventListener('pointerdown', e => {
    if (tryon.flat) return;
    const handle = e.target.closest('.handle');
    const base = { px: e.clientX, py: e.clientY };
    if (handle?.dataset.anchor) {
      const l = selectedLayer();
      drag = { ...base, l, anchor: handle.dataset.anchor, start: [...l.fit.dst[handle.dataset.anchor]] };
    } else if (handle) {
      const l = selectedLayer();
      const g = layerGeom(l, getImg('/images/' + app.item(l.itemId).image));
      l.mesh ||= MESH_ROWS.flatMap(() => MESH_COLS.map(() => [0, 0]));
      const i = Number(handle.dataset.i);
      drag = { ...base, l, mesh: i, start: [...l.mesh[i]], W: g.W, H: g.H };
    } else {
      const el = e.target.closest('.layer');
      tryon.selected = el?.dataset.id || null;
      if (!el) tryon.warp = false;
      const l = selectedLayer();
      drag = l ? { ...base, l, x: l.x, y: l.y, dst: l.fit && copyDst(l.fit.dst) } : null;
      renderTryonLayers();
    }
    if (drag) stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', e => {
    if (!drag) return;
    const k = unitsPerPx();
    const dx = (e.clientX - drag.px) * k, dy = (e.clientY - drag.py) * k;
    if (drag.anchor) {
      drag.l.fit.dst[drag.anchor] = [drag.start[0] + dx, drag.start[1] + dy];
    } else if (drag.mesh !== undefined) {
      drag.l.mesh[drag.mesh] = [drag.start[0] + dx / drag.W, drag.start[1] + dy / drag.H];
    } else if (drag.dst) {
      for (const [key, [x, y]] of Object.entries(drag.dst)) drag.l.fit.dst[key] = [x + dx, y + dy];
    } else {
      drag.l.x = drag.x + dx;
      drag.l.y = drag.y + dy;
    }
    redraw();
  });
  stage.addEventListener('pointerup', () => { drag = null; });
  stage.addEventListener('pointercancel', () => { drag = null; });
  // La rueda solo redimensiona con ⌥ (o pellizcando en el trackpad, que llega con ctrlKey); si no, deja hacer scroll.
  stage.addEventListener('wheel', e => {
    const l = selectedLayer();
    if (!l || tryon.flat || !(e.altKey || e.ctrlKey)) return;
    e.preventDefault();
    const f = e.deltaY < 0 ? 1.04 : 0.96;
    if (l.fit) scaleFit(l, f, f);
    else resizeLayer(l, l.w * f);
  }, { passive: false });
  window.addEventListener('resize', redraw);
  $('#layer-size').addEventListener('input', e => {
    const l = selectedLayer();
    if (!l) return;
    const v = Number(e.target.value);
    if (l.fit) { const f = v / fitWidth(l); scaleFit(l, f, 1); } else resizeLayer(l, v);
  });
  $('#layer-height').addEventListener('input', e => {
    const l = selectedLayer();
    if (!l) return;
    const v = Number(e.target.value);
    if (l.fit) { scaleFit(l, 1, v / Number(e.target.dataset.prev || 100)); e.target.dataset.prev = v; } else { l.sy = v / 100; redraw(); }
  });
  $('#layer-fit').addEventListener('click', () => {
    const l = selectedLayer();
    if (!l) return;
    if (!fitLayer(l)) return toast('Marca los puntos de esta prenda en su ficha («📍 Marcar puntos») para ajustarla al cuerpo');
    renderTryonLayers();
  });
  $('#layer-warp').addEventListener('click', () => { tryon.warp = !tryon.warp; renderTryonLayers(); });
  // Corregir los puntos sobre la foto sin salir del probador: se guardan en la prenda y se reajusta.
  $('#layer-points').addEventListener('click', () => {
    const l = selectedLayer();
    const item = l && app.item(l.itemId);
    const set = item && anchorSetFor(item.category);
    if (!set) return;
    const current = itemAnchors(item) ? item.anchors : l.fit?.src ? { set, pts: l.fit.src } : null;
    openEditor('/images/' + item.image, set, current, async result => {
      Object.assign(item, await api('PUT', '/api/items/' + item.id, { anchors: result }));
      fitLayer(l);
      renderTryonLayers();
      toast('Puntos guardados en la prenda');
    });
  });
  $('#layer-reset').addEventListener('click', () => {
    const l = selectedLayer();
    if (!l) return;
    Object.assign(l, defaultPlacement(app.item(l.itemId)), { sy: 1, mesh: null, fit: null });
    fitLayer(l);
    renderTryonLayers();
  });
  $('#layer-front').addEventListener('click', () => { const l = selectedLayer(); if (l) { l.z = Math.max(...tryon.layers.map(x => x.z)) + 1; renderTryonLayers(); } });
  $('#layer-back').addEventListener('click', () => { const l = selectedLayer(); if (l) { l.z = Math.min(...tryon.layers.map(x => x.z)) - 1; renderTryonLayers(); } });
  $('#layer-remove').addEventListener('click', () => { if (tryon.selected) { tryon.warp = false; toggleLayer(tryon.selected); } });
  $('#tryon-save').addEventListener('click', async () => {
    const looks = app.use('looks');
    if (!tryon.layers.length) return toast('Ponte alguna prenda primero');
    const layout = Object.fromEntries(tryon.layers.map(({ itemId, x, y, w, z, sy, mesh, fit }) => [itemId, { x, y, w, z, sy, mesh, fit }]));
    const data = { name: $('#tryon-name').value.trim() || 'Look del probador', itemIds: tryon.layers.map(l => l.itemId), layout };
    if (tryon.lookId) await looks.update(tryon.lookId, data);
    else tryon.lookId = (await looks.save(data)).id;
    renderTryon();
    toast('Look guardado');
  });
}

export default {
  setup(a) {
    app = a;
    setBody(app.use('body').current());
    app.provide('tryon', { open: openTryon });
    app.use('wardrobe').addFormTool(anchorTool);
    app.on('body:changed', b => { setBody(b); if (mounted) renderTryon(); });
    app.on('items:changed', () => { if (mounted) renderTryon(); });
    app.on('item:deleted', id => { tryon.layers = tryon.layers.filter(l => l.itemId !== id); });
    app.on('looks:changed', () => { if (mounted) renderTryon(); });
  },

  mount(v) {
    v.actions.innerHTML = `
      <div class="segmented" id="tryon-views" role="group" aria-label="Vista">
        <button type="button" data-view="inventory">Inventario</button>
        <button type="button" data-view="flat">Flat lay</button>
        <button type="button" data-view="mannequin">Maniquí</button>
      </div>
      <button type="button" class="btn" id="tryon-clear">Vaciar</button>`;
    v.body.innerHTML = `
      <div class="tryon">
        <div class="tryon-main">
          <div id="layer-controls" class="layer-controls">
            <p class="layer-hint muted small">Toca una prenda sobre el maniquí para ajustarla.</p>
            <label class="field"><span>Ancho</span><input id="layer-size" type="range" min="30" max="420"></label>
            <label class="field"><span>Alto</span><input id="layer-height" type="range" min="50" max="160"></label>
            <div class="layer-buttons">
              <button type="button" class="btn btn-sm" id="layer-fit">Ajustar al cuerpo</button>
              <button type="button" class="btn btn-sm" id="layer-warp">Deformar</button>
              <button type="button" class="btn btn-sm" id="layer-points">Editar puntos de la prenda</button>
              <button type="button" class="btn btn-sm" id="layer-reset">Restablecer</button>
              <button type="button" class="btn btn-sm" id="layer-front">Delante</button>
              <button type="button" class="btn btn-sm" id="layer-back">Detrás</button>
              <button type="button" class="btn btn-sm btn-danger" id="layer-remove">Quitar</button>
            </div>
          </div>
          <div id="stage" class="stage">
            <svg id="mannequin" viewBox="0 0 ${VB_W} ${VB_H}" aria-hidden="true"></svg>
            <div id="layers"></div>
            <div id="flatlay" class="flatlay"></div>
          </div>
          <div class="save-row" id="tryon-save-row">
            <input class="input" id="tryon-name" placeholder="Nombre del look" aria-label="Nombre del look">
            <button type="button" class="btn btn-primary" id="tryon-save">Guardar look</button>
          </div>
          <div class="actions"><button type="button" class="btn" id="tryon-wear">Me lo pongo hoy</button></div>
          <div class="item-details stack" id="tryon-details"></div>
        </div>
        <aside class="tryon-side group">
          <h2>Tus prendas</h2>
          <select class="select" id="tryon-look" aria-label="Cargar un look guardado"></select>
          <select class="select" id="tryon-cat" aria-label="Categoría"><option value="">Todas las categorías</option>${categoryOptions()}</select>
          <p class="slot-filter" id="tryon-slot-filter" hidden><span></span><button type="button" class="btn btn-plain btn-sm">Ver todas</button></p>
          <p class="muted small">Toca una prenda para ponértela. En el inventario, toca un hueco vacío para ver qué prendas caben en él.</p>
          <div id="tryon-items" class="mini-grid"></div>
        </aside>
      </div>`;
    // Sin el módulo Looks no se pueden guardar ni cargar looks.
    const hasLooks = !!app.use('looks');
    $('#tryon-save-row').hidden = !hasLooks;
    $('#tryon-look').hidden = !hasLooks;
    bind();
    mounted = true;
  },

  show: () => renderTryon(),
};
