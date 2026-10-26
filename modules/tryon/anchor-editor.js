// Editor de puntos de ajuste: se añade como herramienta a la ficha de prenda del Armario.
import { $, $$, esc, el, toast } from '/core/client/dom.js';
import { loadImage } from '/core/client/images.js';
import { ANCHOR_SETS, ANCHOR_LINES, anchorSetFor, suggestAnchors } from './fitting.js';

let dialog, draft = null, img = null, dragKey = null, onDone = null;

function render() {
  const { set, pts } = draft;
  $('#anchor-pts').innerHTML = ANCHOR_SETS[set].map(([k, label], i) =>
    `<div class="anchor-pt" data-k="${k}" title="${esc(label)}" style="left:${pts[k][0] * 100}%;top:${pts[k][1] * 100}%">${i + 1}</div>`).join('');
  $('#anchor-lines').innerHTML = ANCHOR_LINES[set].map(([a, b]) =>
    `<line x1="${pts[a][0] * 100}" y1="${pts[a][1] * 100}" x2="${pts[b][0] * 100}" y2="${pts[b][1] * 100}"/>`).join('');
  $('#anchor-legend').innerHTML = ANCHOR_SETS[set].map(([k, label]) => `<li data-k="${k}"${k === dragKey ? ' class="on"' : ''}>${esc(label)}</li>`).join('');
}

function build() {
  dialog = el(`<dialog class="sheet sheet-wide" id="anchor-dialog" aria-labelledby="anchor-title">
    <header class="sheet-head">
      <h2 id="anchor-title">Marca los puntos de la prenda</h2>
      <button type="button" class="btn btn-plain" data-cancel>Cancelar</button>
    </header>
    <div class="sheet-body">
      <p class="muted small">Arrastra cada punto numerado a su sitio. «Izquierda» y «derecha» son tal como ves la foto. Te los propongo yo: mueve solo los que estén mal.</p>
      <div class="anchor-body">
        <div id="anchor-stage" class="anchor-stage">
          <img id="anchor-img" alt="" draggable="false">
          <svg id="anchor-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"></svg>
          <div id="anchor-pts"></div>
        </div>
        <ol id="anchor-legend" class="anchor-legend"></ol>
      </div>
    </div>
    <footer class="sheet-foot">
      <button type="button" class="btn" id="anchor-auto">Proponer de nuevo</button>
      <span class="spacer"></span>
      <button type="button" class="btn btn-primary" id="anchor-ok">Usar estos puntos</button>
    </footer>
  </dialog>`);
  document.body.append(dialog);

  const stageEl = $('#anchor-stage');
  stageEl.addEventListener('pointerdown', e => {
    const pt = e.target.closest('.anchor-pt');
    if (!pt) return;
    dragKey = pt.dataset.k;
    stageEl.setPointerCapture(e.pointerId);
    render();
  });
  stageEl.addEventListener('pointermove', e => {
    if (!dragKey) return;
    const r = $('#anchor-img').getBoundingClientRect();
    const clamp = v => Math.min(1, Math.max(0, v));
    draft.pts[dragKey] = [clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height)];
    render();
  });
  stageEl.addEventListener('pointerup', () => { dragKey = null; render(); });
  $('#anchor-legend').addEventListener('mouseover', e => {
    const k = e.target.closest('li')?.dataset.k;
    $$('.anchor-pt').forEach(p => p.classList.toggle('on', p.dataset.k === k));
  });
  $('#anchor-auto').addEventListener('click', () => { draft.pts = suggestAnchors(draft.set, img); render(); });
  $('[data-cancel]', dialog).addEventListener('click', () => dialog.close());
  $('#anchor-ok').addEventListener('click', () => {
    dialog.close();
    onDone(draft);
  });
}

export async function openEditor(src, set, current, done) {
  if (!dialog) build();
  img = await loadImage(src);
  const suggested = suggestAnchors(set, img);
  // Los puntos guardados con una versión anterior (sin rodillas, por ejemplo) se completan con la propuesta.
  draft = { set, pts: current?.set === set ? { ...suggested, ...structuredClone(current.pts) } : suggested };
  onDone = done;
  $('#anchor-img').src = src;
  $('#anchor-stage').style.setProperty('--ar', img.naturalWidth / img.naturalHeight);
  render();
  dialog.showModal();
}

// Herramienta para la ficha de prenda: botón «Marcar puntos» y su estado.
export const anchorTool = {
  mount(container, form) {
    const box = el(`<div class="anchor-tool">
      <button type="button" class="btn" id="btn-anchors" disabled>Marcar puntos para el probador</button>
      <p class="muted small" id="anchor-status"></p>
    </div>`);
    container.append(box);
    const update = () => {
      const set = anchorSetFor(form.category());
      const current = form.get('anchors');
      $('#btn-anchors').disabled = !set || !form.imageSrc();
      $('#anchor-status').textContent = !set ? 'Esta categoría no necesita puntos.'
        : current?.set === set ? 'Puntos revisados: el probador usará estos.'
        : 'Sin revisar: el probador calculará los puntos analizando la foto.';
    };
    form.on('open', update);
    form.on('category', update);
    // Una foto nueva o recortada cambia las coordenadas: hay que volver a marcar los puntos.
    form.on('image', () => { form.set('anchors', null); update(); });
    form.on('save', data => {
      if (data.anchors?.set !== anchorSetFor(data.category)) data.anchors = null;
    });
    $('#btn-anchors').addEventListener('click', () => {
      openEditor(form.imageSrc(), anchorSetFor(form.category()), form.get('anchors'), result => {
        form.set('anchors', result);
        update();
        toast('Puntos listos: pulsa Guardar en la ficha');
      });
    });
  },
};
