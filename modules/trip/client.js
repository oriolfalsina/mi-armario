// Maleta: prepara la lista de un viaje (días, temporada y etiquetas) con tu ropa, la ropa interior y lo básico,
// y ve marcando lo que metes en la maleta. Las listas se guardan.
import { $, esc, toast, confirmTap } from '/core/client/dom.js';
import { api } from '/core/client/api.js';
import { GROUP, SEASONS, TAGS, tagsOf, tagLabel, tagIcon, isNeutral, isSportOnly } from '/core/client/catalog.js';
import { thumb, icon, emptyState } from '/ui/components.js';

let app;
let chosenTags = new Set();

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const GROUP_LABEL = {
  top: 'Partes de arriba', mid: 'Jerséis', outer: 'Abrigo', bottom: 'Partes de abajo', onepiece: 'Vestidos',
  shoes: 'Calzado', accessory: 'Accesorios', deporte: 'Deporte', extra: 'Ropa interior y básicos',
};

// ---------- Qué llevar ----------
// Cantidades orientativas: una parte de arriba casi por día, menos de abajo (se repiten), capas según el tiempo
// y, de cada cosa, lo más versátil primero: neutro, con las etiquetas del viaje y lo que más te pones.
function plan({ days, season, tags }) {
  const cold = season === 'otoño' || season === 'invierno';
  const fitsSeason = i => !season || !i.seasons?.length || i.seasons.includes(season);
  const rank = i => (tagsOf(i).some(t => tags.includes(t)) ? 2 : 0) + (isNeutral(i) ? 1 : 0) + Math.min(i.wears?.length || 0, 5) / 5;
  const best = (list, n) => [...list].sort((a, b) => rank(b) - rank(a)).slice(0, n);
  const daily = app.state.items.filter(i => !isSportOnly(i) && fitsSeason(i));
  const by = g => daily.filter(i => GROUP[i.category] === g);

  const picks = [
    ...best(by('top'), Math.min(days, Math.ceil(days * 0.8))).map(i => [i, 'top']),
    ...best(by('bottom'), clamp(Math.ceil(days / 3), 1, 4)).map(i => [i, 'bottom']),
    ...(season === 'verano' ? [] : best(by('mid'), cold ? clamp(Math.ceil(days / 4), 1, 2) : 1).map(i => [i, 'mid'])),
    ...(season === 'verano' ? [] : best(by('outer').filter(i => cold || i.category !== 'abrigo'), 1).map(i => [i, 'outer'])),
    ...best(by('shoes'), days > 4 ? 2 : 1).map(i => [i, 'shoes']),
    ...best(by('accessory').filter(i => i.category === 'cinturon'), 1).map(i => [i, 'accessory']),
  ];
  if (tags.includes('deporte')) {
    const sport = app.state.items.filter(i => tagsOf(i).includes('deporte') && fitsSeason(i));
    picks.push(...best(sport.filter(i => GROUP[i.category] === 'top'), clamp(Math.ceil(days / 2), 1, 4)).map(i => [i, 'deporte']));
    picks.push(...best(sport.filter(i => GROUP[i.category] === 'bottom'), clamp(Math.ceil(days / 3), 1, 2)).map(i => [i, 'deporte']));
  }
  // Prendas con otras etiquetas del viaje (playa, fiesta…) que no hayan entrado ya.
  for (const t of tags.filter(t => !['deporte', 'diario'].includes(t))) {
    picks.push(...app.state.items.filter(i => tagsOf(i).includes(t) && fitsSeason(i)).slice(0, 3).map(i => [i, GROUP[i.category] || 'accessory']));
  }
  const seen = new Set();
  const list = picks.filter(([i]) => !seen.has(i.id) && seen.add(i.id)).map(([i, group]) => ({ itemId: i.id, group, checked: false }));

  // Ropa interior y básicos (no están en el armario): una de más por si acaso.
  const style = app.state.profile.style;
  const extra = (label, qty) => ({ extra: label, qty, group: 'extra', checked: false });
  list.push(
    extra(style === 'femenino' ? 'Bragas' : style === 'masculino' ? 'Calzoncillos' : 'Ropa interior', days + 1),
    extra('Calcetines (pares)', days + 1),
    ...(style === 'femenino' ? [extra('Sujetadores', clamp(Math.ceil(days / 3) + 1, 2, 4))] : []),
    extra('Pijama', days > 5 ? 2 : 1),
    ...(tags.includes('deporte') ? [extra('Calcetines de deporte (pares)', clamp(Math.ceil(days / 2), 1, 4))] : []),
    ...(tags.includes('playa') ? [extra('Bañador', days > 4 ? 2 : 1), extra('Chanclas', 1), extra('Toalla de playa', 1)] : []),
    ...(cold ? [extra('Ropa térmica o camiseta interior', clamp(Math.ceil(days / 3), 1, 3))] : []),
  );
  return list;
}

// ---------- Listas guardadas ----------
async function saveList(trip) {
  await api('PUT', '/api/trips/' + trip.id, { list: trip.list });
}

function tripCard(trip) {
  const done = trip.list.filter(e => e.checked).length;
  const groups = Object.keys(GROUP_LABEL).map(g => [g, trip.list.map((e, idx) => ({ ...e, idx })).filter(e => e.group === g)]).filter(([, l]) => l.length);
  const row = e => {
    const item = e.itemId && app.item(e.itemId);
    if (e.itemId && !item) return '';
    return `<li class="trip-row${e.checked ? ' is-done' : ''}">
      <label class="check">
        <input type="checkbox" data-trip="${trip.id}" data-idx="${e.idx}" ${e.checked ? 'checked' : ''}>
        ${item ? `<span class="trip-thumb">${thumb(item)}</span><span>${esc(item.name)}</span>` : `<span>${esc(e.extra)}${e.qty > 1 ? ` <b class="tabular">× ${e.qty}</b>` : ''}</span>`}
      </label>
      <button type="button" class="btn btn-plain btn-sm" data-remove="${e.idx}" data-trip="${trip.id}" aria-label="Quitar de la lista">${icon('close')}</button>
    </li>`;
  };
  const tops = trip.list.filter(e => e.group === 'top').length, bottoms = trip.list.filter(e => e.group === 'bottom').length;
  return `<article class="group trip" data-trip-card="${trip.id}">
    <header class="trip-head">
      <div>
        <h2>${esc(trip.name)}</h2>
        <p class="muted small">${trip.days} ${trip.days === 1 ? 'día' : 'días'}${trip.season ? ' · ' + trip.season : ''}${trip.tags.length ? ' · ' + trip.tags.map(tagLabel).join(', ') : ''}${tops && bottoms ? ` · ${tops * bottoms} combinaciones posibles` : ''}</p>
      </div>
      <button type="button" class="btn btn-danger btn-sm" data-delete="${trip.id}">Borrar</button>
    </header>
    <div class="trip-progress"><span style="width:${trip.list.length ? (done / trip.list.length) * 100 : 0}%"></span></div>
    <p class="small tabular">${done} de ${trip.list.length} en la maleta</p>
    ${groups.map(([g, l]) => `<h3 class="trip-group">${GROUP_LABEL[g]}</h3><ul class="trip-list">${l.map(row).join('')}</ul>`).join('')}
    <div class="trip-add">
      <select class="select" data-add-item="${trip.id}" aria-label="Añadir una prenda">
        <option value="">Añadir una prenda…</option>
        ${app.state.items.filter(i => !trip.list.some(e => e.itemId === i.id)).map(i => `<option value="${i.id}">${esc(i.name)}</option>`).join('')}
      </select>
      <input class="input" data-add-extra="${trip.id}" placeholder="Añadir otra cosa y Enter (p. ej. cargador)">
    </div>
  </article>`;
}

function render() {
  const trips = app.state.trips;
  $('#trips').innerHTML = trips.length ? trips.map(tripCard).join('')
    : emptyState('Aún no tienes ninguna maleta', 'Elige los días y la temporada arriba y prepara la lista.');
}

function renderTagPicker() {
  const all = [...new Set([...Object.keys(TAGS).filter(t => t !== 'diario'), ...app.state.items.flatMap(tagsOf).filter(t => t !== 'diario')])];
  $('#trip-tags').innerHTML = all.map(t =>
    `<button type="button" class="tag-chip" data-tag="${esc(t)}" aria-pressed="${chosenTags.has(t)}">${icon(tagIcon(t))}${esc(tagLabel(t))}</button>`).join('');
}

const findTrip = id => app.state.trips.find(t => t.id === id);

export default {
  async setup(a) {
    app = a;
    app.state.trips ||= [];
    app.on('items:changed', () => $('#trips') && render());
    app.on('item:deleted', id => app.state.trips.forEach(t => { t.list = t.list.filter(e => e.itemId !== id); }));
  },

  mount(v) {
    v.body.innerHTML = `
      <section class="group">
        <h2>Nueva maleta</h2>
        <p class="muted">Te propongo qué llevar de tu armario, más la ropa interior y lo básico. Después puedes quitar o añadir lo que quieras.</p>
        <div class="fields">
          <label class="field"><span>Nombre del viaje</span><input class="input" id="trip-name" placeholder="Lisboa, puente de mayo"></label>
          <label class="field"><span>Días</span><input class="input tabular" id="trip-days" type="number" min="1" max="30" value="4"></label>
          <label class="field"><span>Temporada</span><select class="select" id="trip-season"><option value="">Cualquiera</option>${SEASONS.map(s => `<option value="${s}">${s[0].toUpperCase() + s.slice(1)}</option>`).join('')}</select></label>
        </div>
        <div class="field"><span>Qué vas a hacer (opcional)</span><div class="tag-editor" id="trip-tags"></div></div>
        <div class="actions"><button type="button" class="btn btn-primary" id="trip-create">Preparar maleta</button></div>
      </section>
      <div id="trips" class="stack trips"></div>`;
    renderTagPicker();

    $('#trip-tags').addEventListener('click', e => {
      const t = e.target.closest('[data-tag]')?.dataset.tag;
      if (!t) return;
      if (chosenTags.has(t)) chosenTags.delete(t); else chosenTags.add(t);
      renderTagPicker();
    });
    $('#trip-create').addEventListener('click', async () => {
      const days = clamp(Number($('#trip-days').value) || 1, 1, 30);
      const data = { name: $('#trip-name').value.trim() || `Viaje de ${days} ${days === 1 ? 'día' : 'días'}`, days, season: $('#trip-season').value, tags: [...chosenTags] };
      data.list = plan(data);
      app.state.trips.unshift(await api('POST', '/api/trips', data));
      render();
      toast('Maleta preparada');
    });

    const trips = $('#trips');
    trips.addEventListener('change', async e => {
      const t = e.target;
      if (t.matches('input[type=checkbox][data-trip]')) {
        const trip = findTrip(t.dataset.trip);
        trip.list[t.dataset.idx].checked = t.checked;
        render();
        await saveList(trip);
      }
      if (t.matches('[data-add-item]') && t.value) {
        const trip = findTrip(t.dataset.addItem);
        const item = app.item(t.value);
        trip.list.push({ itemId: item.id, group: GROUP[item.category] || 'accessory', checked: false });
        render();
        await saveList(trip);
      }
    });
    trips.addEventListener('keydown', async e => {
      if (e.key !== 'Enter' || !e.target.matches('[data-add-extra]') || !e.target.value.trim()) return;
      const trip = findTrip(e.target.dataset.addExtra);
      trip.list.push({ extra: e.target.value.trim(), qty: 1, group: 'extra', checked: false });
      render();
      await saveList(trip);
    });
    trips.addEventListener('click', async e => {
      const rm = e.target.closest('[data-remove]');
      if (rm) {
        const trip = findTrip(rm.dataset.trip);
        trip.list.splice(Number(rm.dataset.remove), 1);
        render();
        return saveList(trip);
      }
      const del = e.target.closest('[data-delete]');
      if (del && confirmTap(del, 'Toca otra vez para borrar')) {
        await api('DELETE', '/api/trips/' + del.dataset.delete);
        app.state.trips = app.state.trips.filter(t => t.id !== del.dataset.delete);
        render();
      }
    });
    render();
  },
  show: () => { renderTagPicker(); render(); },
};
