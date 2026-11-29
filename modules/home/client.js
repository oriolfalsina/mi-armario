// Inicio: la semana con el look de cada día, avisos y tarjetas para entrar en cada sección.
// El look del día sale del generador de Looks; el plan se guarda en el servidor (db.plan).
import { $, esc, toast } from '/core/client/dom.js';
import { api } from '/core/client/api.js';
import { flatLay, icon } from '/ui/components.js';
import { CATEGORIES } from '/core/client/catalog.js';

let app;
let selected = null;       // día elegido (YYYY-MM-DD)
let offset = 0;            // semanas respecto a la actual (-1 pasada, 1 la que viene)
const proposals = {};      // día → ids propuestos (se mantienen hasta pedir «otra»)

const iso = d => d.toLocaleDateString('sv');
const todayIso = () => iso(new Date());
const SEASON = ['invierno', 'invierno', 'primavera', 'primavera', 'primavera', 'verano', 'verano', 'verano', 'otoño', 'otoño', 'otoño', 'invierno'];
const seasonOf = date => SEASON[new Date(date + 'T12:00').getMonth()];
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

function week() {
  const now = new Date();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7) + offset * 7);
  return Array.from({ length: 7 }, (_, k) => { const d = new Date(monday); d.setDate(monday.getDate() + k); return d; });
}

const plan = () => (app.state.plan ||= {});
const wornOn = date => app.state.items.filter(i => (i.wears || []).includes(date));

// Días de ir arreglado (Ajustes): camisa o algo más formal.
const dressUp = date => (app.state.profile.dressUpDays || []).includes(new Date(date + 'T12:00').getDay());

function propose(date, again = false) {
  if (proposals[date] && !again) return proposals[date];
  const level = dressUp(date) ? 'smart' : '';
  const s = app.use('looks')?.suggest({ season: seasonOf(date), level, exclude: proposals[date] || [] });
  proposals[date] = s ? s.items.map(i => i.id) : [];
  return proposals[date];
}

// ── Semana ─────────────────────────────────────────────────────────────────────

function renderWeek() {
  const days = week();
  const today = todayIso();
  const fresh = app.state.items.filter(i => !i.draft && !(i.wears || []).length).length;
  const drafts = app.state.items.filter(i => i.draft).length;
  const planned = days.filter(d => plan()[iso(d)] || wornOn(iso(d)).length).length;
  const short = d => d.toLocaleDateString('es', { day: 'numeric', month: 'short' }).replace('.', '');
  $('#home-week-label').textContent = { 0: 'Esta semana', 1: 'La semana que viene', '-1': 'La semana pasada' }[offset]
    ?? `Semana del ${short(days[0])} al ${short(days[6])}`;
  $('#home-week-plan').hidden = !app.use('stylist') || iso(days[6]) < today;
  $('#home-week').innerHTML = days.map(d => {
    const key = iso(d);
    const mark = plan()[key] || wornOn(key).length;
    return `<button type="button" class="home-day${key === today ? ' is-today' : ''}" data-day="${key}" aria-pressed="${key === selected}">
      <span>${esc(d.toLocaleDateString('es', { weekday: 'short' }).replace('.', ''))} <b>${d.getDate()}</b></span>
      ${mark ? '<span class="home-dot" aria-label="con look"></span>' : `<small>${key === today ? 'hoy' : '&nbsp;'}</small>`}
    </button>`;
  }).join('') + `<div class="home-alerts">
      <a class="home-alert" href="#/tidy">${icon('tag')}<span><b>${fresh} sin estrenar</b><small>ver en Orden</small></span></a>
      <span class="home-alert">${icon('calendar')}<span><b>${planned} de 7</b><small>días con look</small></span></span>
      ${drafts ? `<a class="home-alert" href="#/wardrobe">${icon('camera')}<span><b>${drafts} por completar</b><small>fotos en ráfaga</small></span></a>` : ''}
    </div>`;
}

// ── Look del día ───────────────────────────────────────────────────────────────

function renderDay() {
  const date = selected;
  const isToday = date === todayIso();
  const isPast = date < todayIso();
  const worn = wornOn(date);
  const day = plan()[date];
  const planned = day?.itemIds;
  const ids = worn.length ? worn.map(i => i.id) : planned || (isPast ? [] : propose(date));
  const look = ids.map(id => app.item(id)).filter(Boolean);
  const d = new Date(date + 'T12:00');
  const title = isToday ? 'Hoy' : cap(d.toLocaleDateString('es', { weekday: 'long', day: 'numeric' }));
  const [label, text] = worn.length ? ['Lo que llevaste', 'Registrado con «Me lo he puesto hoy».']
    : planned ? [day.name || 'Look elegido', day.why || (isToday ? 'Es lo que tenías pensado para hoy.' : 'Ya tienes conjunto para este día.')]
    : isPast ? ['Sin registrar', 'Ese día no marcaste qué te pusiste.']
    : look.length ? ['Propuesta', 'Una combinación de temporada hecha con tu ropa. Elígela, pide otra o pregunta al estilista.']
    : ['Sin propuesta', 'Necesitas al menos una parte de arriba y una de abajo con foto para esta temporada.'];

  const actions = [];
  if (!worn.length && !isPast) {
    if (planned) actions.push('<button type="button" class="btn" data-act="clear">Quitar</button>');
    else if (look.length) actions.push('<button type="button" class="btn btn-primary" data-act="keep">Elegir para este día</button><button type="button" class="btn" data-act="other">Otra</button>');
    if (isToday && look.length) actions.push(`<button type="button" class="btn${planned ? ' btn-primary' : ''}" data-act="wear">Me lo pongo hoy</button>`);
  }
  if (app.use('stylist') || app.modules.some(m => m.id === 'stylist' && m.enabled)) actions.push(`<a class="btn" href="#/stylist">${icon('chat')}Pedir al estilista</a>`);

  $('#home-copy').innerHTML = `
    <p class="home-eyebrow">${esc(label)} · ${esc(seasonOf(date))}${dressUp(date) ? ' · día arreglado' : ''}</p>
    <h2 class="home-title">${esc(title)}</h2>
    <p class="muted">${esc(text)}</p>
    ${look.length ? `<ul class="home-items">${look.map(i => `<li><span class="home-sw" style="background:${esc(i.swatch || '#888')}"></span>${esc(i.name)}<small>${esc(CATEGORIES[i.category] || '')}</small></li>`).join('')}</ul>` : ''}
    <div class="actions home-actions">${actions.join('')}</div>`;
  $('#home-copy').dataset.ids = JSON.stringify(look.map(i => i.id));
  $('#home-board').innerHTML = look.length ? flatLay(look) : `<p class="home-board-empty">${icon('hanger')}</p>`;
}

// ── Secciones ──────────────────────────────────────────────────────────────────

const SUBTITLE = {
  wardrobe: 'Todas tus prendas', looks: 'Combinaciones y guardados', stylist: 'Chatea sobre tu ropa', trip: 'Prepara la maleta',
  tryon: 'Pruébate un look', gaps: 'Lo que te falta', tidy: 'Revisa y ordena', body: 'Medidas y siluetas', settings: 'Preferencias y móvil',
};

function renderSections() {
  const tabs = app.modules.filter(m => m.enabled && m.tab && m.id !== 'home' && app.loaded.has(m.id))
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  const photos = app.state.items.filter(i => i.image);
  $('#home-rail').innerHTML = tabs.map((m, k) => {
    const badge = m.id === 'wardrobe' ? `${app.state.items.length} prendas` : m.id === 'looks' ? `${app.state.looks.length} guardados` : '';
    // Sin ilustración en ui/art/<id>.jpg, la tarjeta muestra un mosaico con tu ropa.
    const pics = Array.from({ length: 8 }, (_, n) => photos[(n * 5 + k * 3) % Math.max(photos.length, 1)]).filter(Boolean);
    return `<a class="home-card" href="#/${m.id}">
      <img class="home-art" src="/ui/art/${m.id}.jpg" alt="" loading="lazy" onload="this.nextElementSibling?.remove()" onerror="this.remove()">
      <span class="home-mosaic">${pics.map(i => `<span><img src="/images/${encodeURIComponent(i.image)}" alt="" loading="lazy" onerror="this.remove()"></span>`).join('')}</span>
      ${badge ? `<span class="home-badge">${esc(badge)}</span>` : ''}
      <span class="home-card-body"><span><b>${esc(m.name)}</b><small>${esc(SUBTITLE[m.id] || m.description || '')}</small></span><span class="btn btn-primary btn-sm">Entrar</span></span>
    </a>`;
  }).join('');
}

function render() {
  if (!$('#home-week')) return;
  selected ||= todayIso();
  renderWeek();
  renderDay();
  renderSections();
}

const tick = () => {
  const d = new Date();
  const clock = $('#home-clock');
  if (!clock) return;
  clock.textContent = d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
  $('#home-date').textContent = cap(d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }));
};

export default {
  setup(a) {
    app = a;
    app.on('items:changed', render);
    app.on('looks:changed', render);
  },

  mount(v) {
    v.actions.innerHTML = `<span class="home-clock" id="home-clock"></span><span class="home-date muted" id="home-date"></span>`;
    v.body.innerHTML = `
      <div class="home-week-head">
        <button type="button" class="btn btn-sm" data-week="-1" aria-label="Semana anterior">‹</button>
        <b id="home-week-label"></b>
        <button type="button" class="btn btn-sm" data-week="1" aria-label="Semana siguiente">›</button>
        <span class="home-week-spacer"></span>
        <button type="button" class="btn btn-sm" id="home-week-plan">${icon('chat')}Planificar la semana con el estilista</button>
      </div>
      <nav class="home-week" id="home-week" aria-label="Semana"></nav>
      <section class="home-today" aria-live="polite">
        <div class="group home-copy" id="home-copy"></div>
        <div class="home-board" id="home-board"></div>
      </section>
      <div class="home-sections-head">
        <h2>Tu armario</h2>
        <span class="home-rail-nav"><button type="button" class="btn btn-sm" data-rail="-1" aria-label="Anterior">‹</button><button type="button" class="btn btn-sm" data-rail="1" aria-label="Siguiente">›</button></span>
      </div>
      <div class="home-rail" id="home-rail"></div>`;

    v.body.addEventListener('click', async e => {
      const wk = e.target.closest('[data-week]');
      if (wk) {
        offset += Number(wk.dataset.week);
        const days = week().map(iso);
        selected = days.includes(todayIso()) ? todayIso() : days[0];
        renderWeek(); renderDay(); return;
      }
      if (e.target.closest('#home-week-plan')) {
        const days = week().map(iso).filter(d => d >= todayIso());
        const fmt = d => new Date(d + 'T12:00').toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
        return app.use('stylist')?.ask(`Planifica mis looks del ${fmt(days[0])} al ${fmt(days.at(-1))}: un conjunto distinto cada día, sin repetir la parte de arriba, con calzado, y guárdalos en el plan.`);
      }
      const day = e.target.closest('[data-day]');
      if (day) { selected = day.dataset.day; renderWeek(); renderDay(); return; }
      const rail = e.target.closest('[data-rail]');
      if (rail) return $('#home-rail').scrollBy({ left: rail.dataset.rail * 340, behavior: 'smooth' });
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (!act) return;
      const ids = JSON.parse($('#home-copy').dataset.ids || '[]');
      if (act === 'other') propose(selected, true);
      if (act === 'keep') { plan()[selected] = await api('PUT', '/api/plan/' + selected, { itemIds: ids }); toast('Look elegido para ese día'); }
      if (act === 'clear') { await api('DELETE', '/api/plan/' + selected); delete plan()[selected]; }
      if (act === 'wear') {
        await app.use('wardrobe').setWorn(ids.map(id => app.item(id)).filter(Boolean), true);
        toast('Apuntado: hoy llevas este look');
      }
      renderWeek();
      renderDay();
    });

    tick();
    setInterval(tick, 15000);
    render();
  },

  show: render,
};
