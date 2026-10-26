// Orden: revisión del armario por categorías (¿te sigue gustando?) y guía de doblado.
// La decisión se guarda en cada prenda: item.review = { decision: 'keep'|'doubt'|'letgo', dest, at }.
// Añade «Cómo doblarla» a la ficha de prenda del Armario.
import { $, esc, el, toast, confirmTap } from '/core/client/dom.js';
import { api } from '/core/client/api.js';
import { thumb, icon, ICONS } from '/ui/components.js';
import { lightness, colorParts } from '/core/client/colors.js';
import { isSportOnly } from '/core/client/catalog.js';
import { FOLDING, foldGuideFor, guideHtml } from './folding.js';

let app, sheet, guideSheet;

// Orden de la revisión, de lo más fácil de decidir a lo más difícil.
const STEPS = [
  ['Partes de arriba', ['camiseta', 'camisa', 'jersey']],
  ['Partes de abajo', ['pantalon', 'falda', 'shorts']],
  ['Para colgar', ['chaqueta', 'abrigo', 'vestido']],
  ['Bolsos y accesorios', ['bolso', 'gorra', 'gafas', 'bufanda', 'guantes', 'reloj', 'anillo', 'cinturon', 'accesorio']],
  ['Calzado', ['calzado']],
];
const DESTS = { donar: 'Donar', vender: 'Vender', reciclar: 'Reciclar' };
// Días desde la última vez que te la pusiste (o desde que la añadiste, si nunca la has marcado).
const idleDays = item => Math.round((Date.now() - new Date(item.wears?.at(-1) || item.createdAt)) / 86400000);
const IDLE = 180;

// Cómo colocar el armario: colgado de lo más largo y oscuro (izquierda) a lo más corto y claro (derecha);
// en los cajones, cada tipo junto y de oscuro a claro.
const HANG = ['abrigo', 'vestido', 'chaqueta', 'camisa'];
// La ropa de deporte va en su propio cajón; el resto, por tipo.
const DRAWERS = [
  ['Partes de arriba', i => ['camiseta', 'jersey'].includes(i.category) && !isSportOnly(i)],
  ['Partes de abajo', i => ['pantalon', 'shorts', 'falda'].includes(i.category) && !isSportOnly(i)],
  ['Ropa de deporte', i => !HANG.includes(i.category) && i.category !== 'calzado' && isSportOnly(i)],
  ['Accesorios', i => ['bufanda', 'guantes', 'gorra', 'cinturon', 'gafas', 'reloj', 'anillo', 'accesorio'].includes(i.category)],
];
const darkToLight = (a, b) => lightness(colorParts(a)[0]?.hex) - lightness(colorParts(b)[0]?.hex);
const strip = items => `<ol class="arrange-strip">${items.map(i => `<li title="${esc(i.name)}"><span class="tidy-thumb">${thumb(i)}</span></li>`).join('')}</ol>`;

const stepOf = item => STEPS.findIndex(([, cats]) => cats.includes(item.category));
const pending = () => app.state.items.filter(i => !i.review).sort((a, b) => stepOf(a) - stepOf(b));
const byDecision = d => app.state.items.filter(i => i.review?.decision === d);

async function setReview(item, review) {
  Object.assign(item, await api('PUT', '/api/items/' + item.id, { review }));
  app.emit('items:changed');
}

// ---------- Revisión (hoja a pantalla completa, prenda a prenda) ----------
function renderCard() {
  const list = pending();
  const total = app.state.items.length;
  const item = list[0];
  if (!item) {
    sheet.querySelector('.sheet-body').innerHTML = `<div class="review-done">
      <h2>Revisión terminada</h2>
      <p class="muted">Has repasado todo tu armario. Mira abajo lo que vas a dejar ir y las dudas para una segunda vuelta.</p>
    </div>`;
    return;
  }
  const step = stepOf(item);
  sheet.querySelector('.sheet-body').innerHTML = `
    <ol class="review-steps">${STEPS.map(([name], i) => `<li class="${i < step ? 'done' : i === step ? 'now' : ''}">${name}</li>`).join('')}</ol>
    <div class="review-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${total - list.length}">
      <span style="width:${((total - list.length) / total) * 100}%"></span>
    </div>
    <p class="muted small tabular">${total - list.length} de ${total} prendas · quedan ${list.length}</p>
    <div class="review-card">
      <div class="review-photo">${thumb(item)}</div>
      <div class="review-info">
        <h2>${esc(item.name)}</h2>
        <p class="muted">${esc([item.brand, item.colors].filter(Boolean).join(' · '))}</p>
        <p class="small review-usage${idleDays(item) > IDLE ? ' is-idle' : ''}">${esc(app.use('wardrobe').usageText(item))}${idleDays(item) > IDLE ? ' Hace más de 6 meses que no te la pones.' : ''}</p>
        <p class="review-question">Cógela con las manos. ¿Te sigue gustando de verdad?</p>
        <div class="review-actions" data-id="${item.id}">
          <button type="button" class="btn btn-primary" data-decide="keep">Me la quedo</button>
          <button type="button" class="btn" data-decide="doubt">Dudo</button>
          <button type="button" class="btn" data-decide="letgo">La dejo ir</button>
        </div>
        <div class="review-dest" hidden>
          <p>¿Qué vas a hacer con ella?</p>
          <div class="review-actions">${Object.entries(DESTS).map(([k, v]) => `<button type="button" class="btn" data-dest="${k}">${v}</button>`).join('')}</div>
        </div>
        <p class="muted small">Atajos: 1 me la quedo · 2 dudo · 3 la dejo ir</p>
      </div>
    </div>`;
}

async function decide(decision, dest = null) {
  const item = pending()[0];
  if (!item) return;
  if (decision === 'letgo' && !dest) {
    sheet.querySelector('.review-dest').hidden = false;
    return;
  }
  await setReview(item, { decision, dest, at: new Date().toISOString() });
  if (decision === 'letgo') toast(`Gracias por todo, ${item.name}`);
  renderCard();
}

function buildSheets() {
  sheet = el(`<dialog class="sheet sheet-wide" id="review-sheet" aria-labelledby="review-title">
    <header class="sheet-head"><h2 id="review-title">Revisión del armario</h2><button type="button" class="btn btn-plain" data-close>Terminar por hoy</button></header>
    <div class="sheet-body"></div>
  </dialog>`);
  guideSheet = el(`<dialog class="sheet" id="fold-sheet" aria-labelledby="fold-title">
    <header class="sheet-head"><h2 id="fold-title"></h2><button type="button" class="btn btn-plain" data-close>Cerrar</button></header>
    <div class="sheet-body"></div>
  </dialog>`);
  document.body.append(sheet, guideSheet);
  for (const d of [sheet, guideSheet]) d.querySelector('[data-close]').addEventListener('click', () => d.close());
  sheet.addEventListener('click', e => {
    const b = e.target.closest('[data-decide], [data-dest]');
    if (!b) return;
    if (b.dataset.dest) decide('letgo', b.dataset.dest);
    else decide(b.dataset.decide);
  });
  sheet.addEventListener('keydown', e => {
    const d = { 1: 'keep', 2: 'doubt', 3: 'letgo' }[e.key];
    if (d) { e.preventDefault(); decide(d); }
  });
}

function openGuide(guide) {
  $('#fold-title').textContent = guide.title;
  guideSheet.querySelector('.sheet-body').innerHTML = guideHtml(guide, ICONS);
  guideSheet.showModal();
}

// ---------- Pestaña ----------
function render() {
  const total = app.state.items.length;
  const left = pending().length;
  const done = total - left;
  $('#tidy-summary').innerHTML = total ? `
    <div class="review-progress"><span style="width:${(done / total) * 100}%"></span></div>
    <p class="tabular">${done} de ${total} prendas revisadas · <b>${byDecision('keep').length}</b> te quedas · <b>${byDecision('doubt').length}</b> dudas · <b>${byDecision('letgo').length}</b> dejas ir</p>`
    : '<p class="muted">Añade prendas en el Armario para empezar.</p>';
  $('#tidy-start').hidden = !left;
  $('#tidy-start').textContent = done ? 'Continuar revisión' : 'Empezar revisión';
  $('#tidy-restart').hidden = !done;

  const letgo = byDecision('letgo');
  $('#tidy-letgo').innerHTML = letgo.length ? Object.entries(DESTS).map(([k, v]) => {
    const list = letgo.filter(i => i.review.dest === k);
    return list.length ? `<h3>${v} <span class="muted tabular">(${list.length})</span></h3>
      <ul class="rows">${list.map(i => `<li class="tidy-row" data-id="${i.id}">
        <span class="tidy-thumb">${thumb(i)}</span><span class="tidy-name">${esc(i.name)}</span>
        <button type="button" class="btn btn-sm" data-undo>Deshacer</button>
        <button type="button" class="btn btn-sm btn-danger" data-remove>Ya no la tengo</button>
      </li>`).join('')}</ul>` : '';
  }).join('') : '<p class="muted">Nada por ahora. Lo que decidas dejar ir aparecerá aquí, separado en donar, vender y reciclar.</p>';

  const items = app.state.items.filter(i => i.review?.decision !== 'letgo');
  const hang = items.filter(i => HANG.includes(i.category))
    .sort((a, b) => HANG.indexOf(a.category) - HANG.indexOf(b.category) || darkToLight(a, b));
  const drawers = DRAWERS.map(([name, test]) => [name, items.filter(test).sort(darkToLight)]).filter(([, l]) => l.length);
  $('#tidy-arrange').innerHTML = `
    <h3>Colgado <span class="muted small">· de izquierda a derecha</span></h3>
    ${hang.length ? strip(hang) : '<p class="muted small">Nada que colgar todavía (abrigos, chaquetas, vestidos y camisas).</p>'}
    <h3>En cajones <span class="muted small">· cada tipo junto, de oscuro a claro</span></h3>
    ${drawers.map(([name, l]) => `<p class="small arrange-label">${name}</p>${strip(l)}`).join('') || '<p class="muted small">Nada en cajones todavía.</p>'}`;

  const idle = app.state.items.filter(i => i.review?.decision !== 'letgo' && idleDays(i) > IDLE).sort((a, b) => idleDays(b) - idleDays(a));
  $('#tidy-idle').innerHTML = idle.length
    ? `<ul class="rows">${idle.map(i => `<li class="tidy-row" data-id="${i.id}"><span class="tidy-thumb">${thumb(i)}</span>
        <span class="tidy-name">${esc(i.name)}</span><span class="muted small tabular">${idleDays(i)} días</span></li>`).join('')}</ul>`
    : '<p class="muted">Todo lo que tienes lo has usado en los últimos 6 meses. Marca «Me lo he puesto hoy» en tus prendas o looks para que esto sea fiable.</p>';

  const doubts = byDecision('doubt');
  $('#tidy-doubts').innerHTML = doubts.length
    ? `<ul class="rows">${doubts.map(i => `<li class="tidy-row" data-id="${i.id}">
        <span class="tidy-thumb">${thumb(i)}</span><span class="tidy-name">${esc(i.name)}</span>
        <button type="button" class="btn btn-sm" data-undo>Volver a revisar</button></li>`).join('')}</ul>`
    : '<p class="muted">Sin dudas pendientes.</p>';
}

export default {
  setup(a) {
    app = a;
    buildSheets();
    app.on('items:changed', () => $('#tidy-summary') && render());
    // En la ficha de prenda: «Cómo doblarla», según la categoría elegida.
    app.use('wardrobe').addFormTool({
      mount(container, form) {
        const btn = el('<button type="button" class="btn" id="btn-fold">Cómo doblarla</button>');
        container.append(btn);
        const update = () => {
          const g = foldGuideFor(form.category());
          btn.hidden = !g;
          btn.textContent = g?.hang ? 'Cómo colgarla' : 'Cómo doblarla';
        };
        form.on('open', update);
        form.on('category', update);
        btn.addEventListener('click', () => openGuide(foldGuideFor(form.category())));
      },
    });
  },

  mount(v) {
    v.body.innerHTML = `
      <section class="group">
        <h2>Revisión por categorías</h2>
        <p class="muted">Repasa tus prendas una a una, en este orden: arriba, abajo, para colgar, accesorios y calzado. Quédate solo con lo que de verdad te gusta.</p>
        <div id="tidy-summary"></div>
        <div class="actions">
          <button type="button" class="btn btn-primary" id="tidy-start">Empezar revisión</button>
          <button type="button" class="btn btn-plain" id="tidy-restart">Empezar de nuevo</button>
        </div>
      </section>
      <section class="group"><h2>Para dejar ir</h2><p class="muted">Despídete y dales una segunda vida.</p><div id="tidy-letgo"></div></section>
      <section class="group"><h2>Dudas</h2><p class="muted">Vuelve a ellas al final, con calma.</p><div id="tidy-doubts"></div></section>
      <section class="group"><h2>Hace tiempo que no te lo pones</h2><p class="muted">Más de 6 meses sin marcarlo como puesto: buenas candidatas para la revisión.</p><div id="tidy-idle"></div></section>
      <section class="group"><h2>Cómo colocarlo</h2><p class="muted">Tu armario en el orden en que debería quedar. Lo pesado y oscuro a la izquierda, subiendo hacia lo ligero y claro: da sensación de orden y se encuentra todo antes.</p><div id="tidy-arrange"></div></section>
      <section class="group">
        <h2>Cómo doblar y colgar</h2>
        <p class="muted">Doblado vertical: cada prenda acaba como un rectángulo que se sostiene de pie, así ves todo el cajón de un vistazo.</p>
        <div class="fold-cards">${Object.entries(FOLDING).map(([k, g]) => `
          <button type="button" class="fold-card" data-guide="${k}">${icon(g.icon)}<span>${esc(g.title)}</span></button>`).join('')}</div>
      </section>`;

    $('#tidy-start').addEventListener('click', () => { renderCard(); sheet.showModal(); });
    $('#tidy-restart').addEventListener('click', async () => {
      if (!confirmTap($('#tidy-restart'), 'Toca otra vez para borrar las decisiones')) return;
      for (const i of app.state.items.filter(x => x.review)) Object.assign(i, await api('PUT', '/api/items/' + i.id, { review: null }));
      app.emit('items:changed');
    });
    v.body.addEventListener('click', async e => {
      const g = e.target.closest('[data-guide]');
      if (g) return openGuide(FOLDING[g.dataset.guide]);
      const row = e.target.closest('.tidy-row');
      if (!row) return;
      const item = app.item(row.dataset.id);
      if (e.target.closest('[data-undo]')) return setReview(item, null);
      if (e.target.closest('[data-remove]') || !e.target.closest('button')) app.use('wardrobe').open(item);
    });
    render();
  },
  show: render,
};
