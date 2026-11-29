// Fotos en ráfaga: haz fotos seguidas (o elige varias); cada una se recorta en el Mac y se guarda
// como prenda «por completar». Luego el estilista (o tú) rellena las fichas.
import { $, el, esc, toast } from '/core/client/dom.js';
import { api } from '/core/client/api.js';
import { CATEGORIES } from '/core/client/catalog.js';
import { dominantColor } from '/core/client/colors.js';
import { prepareFile, resizeImage } from '/core/client/images.js';
import { icon } from '/ui/components.js';

const QUICK = ['', 'camiseta', 'camisa', 'jersey', 'chaqueta', 'abrigo', 'pantalon', 'shorts', 'vestido', 'calzado', 'accesorio'];
const STATUS = { wait: 'En cola', prep: 'Preparando…', cut: 'Recortando…', save: 'Guardando…', ok: 'Guardada', plain: 'Guardada sin recortar', err: 'Error' };

let app, sheet, queue = Promise.resolve(), saved = 0, cutoutOn = false;
const toDataUrl = blob => new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });

function build() {
  sheet = el(`<dialog class="sheet burst-sheet" aria-labelledby="burst-title">
    <header class="sheet-head"><h2 id="burst-title">Fotos en ráfaga</h2><button type="button" class="btn btn-plain" data-close>Cerrar</button></header>
    <div class="sheet-body">
      <p class="muted">Haz fotos una tras otra: cada una se recorta y se guarda como «Por completar». Después pídele al estilista que rellene las fichas, o hazlo tú.</p>
      <label class="field"><span>Qué vas a fotografiar (opcional)</span>
        <select class="select" id="burst-cat">${QUICK.map(c => `<option value="${c}">${c ? esc(CATEGORIES[c]) : 'Sin decidir'}</option>`).join('')}</select>
      </label>
      <div class="burst-buttons">
        <label class="btn btn-primary burst-shoot">${icon('camera')}Hacer foto<input type="file" accept="image/*" capture="environment" hidden data-burst></label>
        <label class="btn">${icon('plus')}Elegir varias<input type="file" accept="image/*,.heic" multiple hidden data-burst></label>
      </div>
      <ul class="burst-queue" id="burst-queue" aria-live="polite"></ul>
    </div>
    <footer class="sheet-foot">
      <span class="muted small" id="burst-count"></span><span class="spacer"></span>
      <button type="button" class="btn" id="burst-ask" hidden>${icon('chat')}Que las complete el estilista</button>
      <button type="button" class="btn btn-primary" data-close>Hecho</button>
    </footer>
  </dialog>`);
  document.body.append(sheet);
  sheet.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => sheet.close()));
  sheet.addEventListener('change', e => {
    if (!e.target.matches('[data-burst]')) return;
    for (const file of e.target.files) enqueue(file);
    e.target.value = '';
  });
  $('#burst-ask', sheet).addEventListener('click', () => {
    sheet.close();
    app.use('stylist')?.ask('Completa las prendas por completar: mira sus fotos y rellena sus fichas.');
  });
}

function enqueue(file) {
  const row = el(`<li class="burst-row"><span class="burst-thumb">${icon('hanger')}</span><span class="burst-status">${STATUS.wait}</span></li>`);
  $('#burst-queue', sheet).prepend(row);
  const category = $('#burst-cat', sheet).value;
  queue = queue.then(() => process(file, category, row));
}

async function process(file, category, row) {
  const set = (key, extra = '') => { row.querySelector('.burst-status').textContent = STATUS[key] + extra; row.dataset.state = key; };
  try {
    set('prep');
    let { dataUrl } = await prepareFile(file);
    row.querySelector('.burst-thumb').innerHTML = `<img src="${dataUrl}" alt="">`;
    let state = 'plain';
    if (cutoutOn) {
      set('cut');
      const r = await fetch('/api/cutout', { method: 'POST', body: await (await fetch(dataUrl)).blob() });
      if (r.ok) {
        // Recorta los márgenes transparentes, como al guardar una foto ya recortada.
        dataUrl = await resizeImage(new File([await r.blob()], 'recorte.png', { type: 'image/png' }));
        row.querySelector('.burst-thumb').innerHTML = `<img src="${dataUrl}" alt="">`;
        state = 'ok';
      }
    }
    set('save');
    const swatch = await dominantColor(dataUrl).catch(() => null);
    const item = await api('POST', '/api/items', {
      name: category ? `${CATEGORIES[category]} por completar` : 'Prenda por completar', category, draft: true, image: dataUrl, swatch,
    });
    app.state.items.unshift(item);
    app.emit('items:changed');
    saved++;
    set(state);
  } catch (e) {
    set('err', `: ${e.message || 'no se pudo guardar'}`);
  }
  $('#burst-count', sheet).textContent = saved ? `${saved} ${saved === 1 ? 'prenda guardada' : 'prendas guardadas'}` : '';
  $('#burst-ask', sheet).hidden = !saved || !app.use('stylist');
}

export async function openBurst(a) {
  app = a;
  if (!sheet) {
    build();
    cutoutOn = await fetch('/api/cutout').then(r => r.json()).then(j => j.available).catch(() => false);
  }
  saved = 0;
  $('#burst-queue', sheet).innerHTML = '';
  $('#burst-count', sheet).textContent = '';
  $('#burst-ask', sheet).hidden = true;
  sheet.showModal();
}

// Prendas por completar: aviso encima de la cuadrícula.
export function draftsNotice(a) {
  const n = a.state.items.filter(i => i.draft).length;
  if (!n) return '';
  return `<div class="drafts-notice">
    <span><b>${n} ${n === 1 ? 'prenda' : 'prendas'} por completar.</b> El estilista puede rellenar las fichas mirando las fotos.</span>
    <span class="drafts-actions"><button type="button" class="btn btn-sm" data-drafts>Ver</button>${a.use('stylist') ? `<button type="button" class="btn btn-sm btn-primary" data-drafts-ask>${icon('chat')}Completar</button>` : ''}</span>
  </div>`;
}
