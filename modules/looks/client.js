// Looks: combinaciones generadas con reglas locales y looks guardados.
// Ofrece el servicio «looks» (guardar/actualizar) y usa el probador solo si está activo.
import { $, esc, toast } from '/core/client/dom.js';
import { api } from '/core/client/api.js';
import { GROUP, isNeutral, isPatterned, tagsOf, tagLabel, isSportOnly } from '/core/client/catalog.js';
import { flatLay, inventory, attachInventory, itemDetails, emptyState } from '/ui/components.js';

let app;
let suggested = [];
let view = 'inventory'; // cómo se ven las tarjetas: «inventory» o «flat»
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

// occasion: «diario» deja fuera la ropa solo de deporte; una etiqueta (deporte, casa, trabajo…) usa solo prendas con ella.
function candidates(season, level, occasion = 'diario') {
  const forOccasion = i => (occasion === 'diario' ? !isSportOnly(i) : tagsOf(i).includes(occasion));
  const fits = i => {
    if (!forOccasion(i)) return false;
    if (occasion === 'deporte') return !season || !i.seasons?.length || i.seasons.includes(season);
    if (season && i.seasons?.length && !i.seasons.includes(season)) return false;
    const f = i.formality || 2;
    if (level === 'casual' && f > 2) return false;
    if (level === 'smart' && (f < 2 || f > 4)) return false;
    if (level === 'formal' && f < 3) return false;
    return true;
  };
  const by = g => app.state.items.filter(i => GROUP[i.category] === g && (g === 'accessory' ? forOccasion(i) : fits(i)));
  // Debajo de un jersey vale cualquier camiseta o camisa, aunque sea «de verano».
  const underLayer = app.state.items.filter(i => GROUP[i.category] === 'top' && (season ? candidates(null, level, occasion).top.includes(i) : fits(i)));
  // Capas según la temporada, por encima de lo que diga cada prenda: en verano nada de abrigo, chaqueta ni jersey;
  // en primavera, chaqueta ligera sí pero abrigo no.
  const layers = g => {
    if (season === 'verano') return [];
    const list = by(g);
    return season === 'primavera' && g === 'outer' ? list.filter(i => i.category !== 'abrigo') : list;
  };
  return { season, occasion, top: by('top'), underLayer, mid: layers('mid'), bottom: by('bottom'), onepiece: by('onepiece'), outer: layers('outer'), shoes: by('shoes'), accessory: by('accessory') };
}

function buildLook(c) {
  const items = [];
  const useOnepiece = c.onepiece.length && (!c.top.length || !c.bottom.length || Math.random() < 0.3);
  const cold = c.season === 'otoño' || c.season === 'invierno';
  if (useOnepiece) items.push(pick(c.onepiece));
  else if ((c.top.length || c.mid.length) && c.bottom.length) {
    // Capa base (camiseta o camisa) y, encima, a veces un jersey: siempre si hace frío o si no hay base.
    const withMid = c.mid.length && (cold || !c.top.length || Math.random() < 0.35);
    const bases = withMid ? c.underLayer : c.top;
    const base = bases.length ? pick(bases) : null;
    if (base) items.push(base);
    items.push(pick(c.bottom));
    if (withMid) items.push(pick(c.mid));
  } else return null;
  if (c.outer.length && (cold || (c.occasion !== 'deporte' && Math.random() < 0.4))) items.push(pick(c.outer));
  if (c.shoes.length) items.push(pick(c.shoes));
  if (c.accessory.length && Math.random() < 0.5) items.push(pick(c.accessory));
  return items;
}

// Puntuación sencilla: base neutra, como mucho una prenda estampada y una de color «protagonista».
function scoreLook(items) {
  const patterned = items.filter(isPatterned).length;
  const colorful = items.filter(i => !isNeutral(i)).length;
  // El jersey va por encima: no cuenta para la mezcla de formalidades.
  const formalities = items.filter(i => GROUP[i.category] !== 'mid').map(i => i.formality || 2);
  const spread = Math.max(...formalities) - Math.min(...formalities);
  return 10 - Math.max(0, patterned - 1) * 4 - Math.max(0, colorful - 1) * 2 - spread * 1.5 + (colorful === 1 ? 1 : 0);
}

function explainLook(items) {
  const statement = items.find(i => isPatterned(i) || !isNeutral(i));
  if (!statement) return 'Base totalmente neutra: fácil de llevar y combina con cualquier accesorio.';
  return `La prenda protagonista es «${statement.name}»; el resto acompaña en tonos más neutros.`;
}

const explainGym = items => {
  const statement = items.find(i => isPatterned(i) || !isNeutral(i));
  return statement ? `Para entrenar, con «${statement.name}» como toque de color.` : 'Para entrenar: cómodo y en tonos neutros.';
};

function generate() {
  const occasion = $('#look-occasion').value;
  const c = candidates($('#look-season').value, occasion === 'deporte' ? '' : $('#look-formality').value, occasion);
  const seen = new Set();
  const options = [];
  for (let n = 0; n < 60; n++) {
    const items = buildLook(c);
    if (!items) break;
    const key = items.map(i => i.id).sort().join();
    if (seen.has(key)) continue;
    seen.add(key);
    options.push({ items, score: scoreLook(items) });
  }
  suggested = options.sort((a, b) => b.score - a.score).slice(0, 3).map((o, idx) => ({
    name: `${occasion === 'diario' ? 'Combinación' : tagLabel(occasion)} ${idx + 1}`, itemIds: o.items.map(i => i.id),
    why: occasion === 'deporte' ? explainGym(o.items) : explainLook(o.items),
  }));
  renderSuggested(options.length === 0, occasion);
}

function lookCard(look, actions) {
  const items = look.itemIds.map(id => app.item(id)).filter(Boolean);
  return `<article class="look group">
    <header class="look-head"><h3>${esc(look.name)}</h3><div class="look-actions">${actions}</div></header>
    <div class="look-preview look-${view}">${view === 'inventory'
      ? inventory(items, { silhouette: app.use('body')?.current()?.url })
      : flatLay(items, 'Las prendas de este look no tienen foto.')}</div>
    <div class="look-detail"></div>
    <p class="look-names small">${items.map(i => esc(i.name)).join(' · ')}</p>
    ${look.why ? `<p class="muted small">${esc(look.why)}</p>` : ''}
  </article>`;
}

// Ocasiones: «Día a día» y cada etiqueta que uses (menos «día a día», que ya es la primera).
function renderOccasions() {
  const sel = $('#look-occasion');
  if (!sel) return;
  const current = sel.value || 'diario';
  const tags = [...new Set(app.state.items.flatMap(tagsOf))].filter(t => t !== 'diario');
  sel.innerHTML = `<option value="diario">Día a día</option>${tags.map(t => `<option value="${esc(t)}">${esc(tagLabel(t))}</option>`).join('')}`;
  sel.value = tags.includes(current) ? current : 'diario';
  $('#look-formality-field').hidden = sel.value === 'deporte';
}

const tryButton = attr => (app.use('tryon') ? `<button type="button" class="btn btn-sm" ${attr}>Probar</button>` : '');

function renderSuggested(none = false, occasion = 'diario') {
  $('#looks-suggested').innerHTML = none
    ? `<p class="muted">${occasion !== 'diario'
      ? `Necesitas al menos una parte de arriba y una de abajo con la etiqueta «${tagLabel(occasion)}». Añádela en la ficha de tus prendas.`
      : 'Necesitas al menos una parte de arriba y una de abajo (o un vestido) que encajen con los filtros.'}</p>`
    : suggested.map((l, i) => lookCard(l, `${tryButton(`data-try="${i}"`)}<button type="button" class="btn btn-sm btn-primary" data-save="${i}">Guardar</button>`)).join('');
}

function renderSaved() {
  const looks = app.state.looks;
  $('#looks-saved').innerHTML = looks.length
    ? looks.map(l => lookCard(l, `<button type="button" class="btn btn-sm btn-primary" data-wear="${l.id}">Me lo pongo hoy</button>${tryButton(`data-try-saved="${l.id}"`)}<button type="button" class="btn btn-sm btn-danger" data-del="${l.id}">Eliminar</button>`)).join('')
    : emptyState('Aún no tienes looks guardados', 'Genera combinaciones arriba o monta uno en el probador y guárdalo.');
}

const service = {
  async save(data) {
    const look = await api('POST', '/api/looks', data);
    app.state.looks.unshift(look);
    app.emit('looks:changed');
    return look;
  },
  async update(id, data) {
    const look = await api('PUT', '/api/looks/' + id, data);
    Object.assign(app.state.looks.find(l => l.id === id), look);
    app.emit('looks:changed');
    return look;
  },
};

export default {
  setup(a) {
    app = a;
    app.state.looks ||= [];
    app.provide('looks', service);
    app.on('looks:changed', () => $('#looks-saved') && renderSaved());
    app.on('items:changed', () => { if ($('#looks-saved')) { renderSaved(); renderOccasions(); } });
    // La prenda borrada desaparece también de los looks en memoria (el servidor ya la quitó).
    app.on('item:deleted', id => app.state.looks.forEach(l => { l.itemIds = l.itemIds.filter(x => x !== id); }));
  },

  mount(v) {
    v.actions.innerHTML = `<div class="segmented" id="looks-view" role="group" aria-label="Vista de los looks">
      <button type="button" data-view="inventory" aria-pressed="true">Inventario</button>
      <button type="button" data-view="flat" aria-pressed="false">Flat lay</button>
    </div>`;
    v.actions.addEventListener('click', e => {
      const b = e.target.closest('[data-view]');
      if (!b) return;
      view = b.dataset.view;
      v.actions.querySelectorAll('[data-view]').forEach(x => x.setAttribute('aria-pressed', x === b));
      if (suggested.length) renderSuggested();
      renderSaved();
    });
    v.body.innerHTML = `
      <section class="group">
        <h2>Crear combinaciones</h2>
        <p class="muted">Con tu ropa y unas reglas sencillas: base neutra y una sola prenda protagonista.</p>
        <div class="fields">
          <label class="field"><span>Ocasión</span>
            <select id="look-occasion" class="select"></select>
          </label>
          <label class="field" id="look-formality-field"><span>Formalidad</span>
            <select id="look-formality" class="select"><option value="">Cualquiera</option><option value="casual">Casual (1–2)</option><option value="smart">Arreglado (3)</option><option value="formal">Formal (4–5)</option></select>
          </label>
          <label class="field"><span>Temporada</span>
            <select id="look-season" class="select"><option value="">Cualquiera</option><option value="primavera">Primavera</option><option value="verano">Verano</option><option value="otoño">Otoño</option><option value="invierno">Invierno</option></select>
          </label>
        </div>
        <div class="actions"><button type="button" id="looks-generate" class="btn btn-primary">Generar 3 combinaciones</button></div>
      </section>
      <div id="looks-suggested" class="looks-list"></div>
      <div class="group-head"><h2>Guardados</h2></div>
      <div id="looks-saved" class="looks-list"></div>`;
    $('#looks-generate').addEventListener('click', generate);
    // En el deporte la formalidad no aplica.
    $('#look-occasion').addEventListener('change', e => { $('#look-formality-field').hidden = e.target.value === 'deporte'; });
    renderOccasions();
    // Al tocar una prenda del inventario, su descripción aparece debajo, dentro de la misma tarjeta.
    attachInventory(v.body, id => app.item(id), {
      onSelect: (item, slot) => { slot.closest('.look').querySelector('.look-detail').innerHTML = itemDetails(item); },
    });
    v.body.addEventListener('click', async e => {
      const t = e.target.closest('button');
      if (!t) return;
      const tryon = app.use('tryon');
      if (t.dataset.try !== undefined) return tryon?.open(suggested[t.dataset.try].itemIds);
      if (t.dataset.trySaved) { const look = app.state.looks.find(l => l.id === t.dataset.trySaved); return tryon?.open(look.itemIds, look); }
      if (t.dataset.save !== undefined) {
        const s = suggested[t.dataset.save];
        const name = prompt('Nombre del look', s.name);
        if (name === null) return;
        await service.save({ ...s, name: name || s.name });
        toast('Look guardado');
      }
      if (t.dataset.wear) {
        const look = app.state.looks.find(l => l.id === t.dataset.wear);
        await app.use('wardrobe').setWorn(look.itemIds.map(id => app.item(id)).filter(Boolean), true);
        toast(`Apuntado: hoy llevas «${look.name}»`);
      }
      if (t.dataset.del) {
        await api('DELETE', '/api/looks/' + t.dataset.del);
        app.state.looks = app.state.looks.filter(l => l.id !== t.dataset.del);
        renderSaved();
      }
    });
    renderSaved();
  },
};
