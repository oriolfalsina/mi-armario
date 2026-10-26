// Mi cuerpo: medidas, tipo de cuerpo y consejos. Ofrece el servicio «body» (la silueta adaptada a tus medidas).
import { $, $$, esc, toast } from '/core/client/dom.js';
import { buildBody, MODELS, VB_W, VB_H, CX } from './model.js';

let app;
let body = null;

const SHAPES = {
  'reloj de arena': {
    desc: 'Hombros/pecho y cadera parecidos, con la cintura claramente marcada.',
    favor: ['Prendas que marquen la cintura (cinturones, cruzados, entallados)', 'Tejidos con caída que sigan la silueta', 'Pantalones de tiro medio-alto', 'Escotes en V o de pico'],
    avoid: ['Prendas muy rectas u oversize que oculten la cintura', 'Volúmenes solo arriba o solo abajo'],
  },
  'triángulo (pera)': {
    desc: 'La cadera es más ancha que los hombros y el pecho.',
    favor: ['Dar volumen y detalle arriba: estampados, cuellos, hombreras suaves', 'Colores claros arriba y oscuros abajo', 'Pantalones rectos o algo acampanados', 'Chaquetas que acaben en la cintura o justo por debajo de la cadera'],
    avoid: ['Bolsillos o estampados grandes en la cadera', 'Pantalones muy pitillo con parte de arriba muy ceñida'],
  },
  'triángulo invertido': {
    desc: 'Los hombros o el pecho son más anchos que la cadera.',
    favor: ['Dar volumen abajo: pantalones rectos, anchos o cargo', 'Escotes en V que alarguen el torso', 'Colores oscuros arriba y claros o estampados abajo', 'Partes de arriba sencillas, sin hombreras'],
    avoid: ['Hombreras, mangas abullonadas o rayas horizontales arriba', 'Cuellos muy cerrados y voluminosos'],
  },
  'rectángulo': {
    desc: 'Hombros, cintura y cadera bastante alineados.',
    favor: ['Crear curvas o estructura: capas, chaquetas estructuradas', 'Cinturones para insinuar la cintura', 'Juegos de texturas y volúmenes', 'Pantalones con pinzas o de pierna ancha'],
    avoid: ['Conjuntos totalmente rectos y del mismo tejido de arriba a abajo'],
  },
  'ovalado': {
    desc: 'El volumen se concentra en la zona media.',
    favor: ['Prendas con caída que no se peguen al abdomen', 'Escotes en V y cortes verticales que alarguen', 'Capas abiertas (chaquetas, cárdigans largos)', 'Pantalones de tiro medio y pierna recta'],
    avoid: ['Cinturones a la altura de la cintura', 'Tejidos muy rígidos o muy ceñidos en el centro'],
  },
};

function classify({ shoulders, bust, waist, hips }) {
  const top = Math.max(bust, shoulders ? shoulders * 0.95 : 0);
  if (waist >= bust * 0.95 && waist >= hips * 0.95) return 'ovalado';
  if (Math.abs(bust - hips) / hips <= 0.05 && waist / Math.max(bust, hips) <= 0.78) return 'reloj de arena';
  if (hips > top * 1.05) return 'triángulo (pera)';
  if (top > hips * 1.05) return 'triángulo invertido';
  return 'rectángulo';
}

const MEASURES = [
  ['shoulders', 'Hombros', 'Opcional. Rodea los hombros por su parte más ancha, con los brazos relajados.'],
  ['bust', 'Pecho', 'Por la parte más prominente del pecho, pasando bajo las axilas.'],
  ['waist', 'Cintura', 'La parte más estrecha del torso, normalmente unos dedos por encima del ombligo.'],
  ['hips', 'Cadera', 'La parte más ancha de cadera y glúteos, con los pies juntos.'],
];

const silhouette = () => `<image href="${body.url}" x="0" y="0" width="${VB_W}" height="${VB_H}"/>`;

// Esquema de dónde medir: la silueta con una «cinta» numerada en cada altura.
function renderGuide() {
  if (!body) return;
  const lm = body.lm;
  const y = { shoulders: lm.shoulder + 8, bust: lm.bust, waist: lm.waist, hips: lm.hip };
  $('#measure-svg').innerHTML = silhouette() + MEASURES.map(([key], n) => {
    const rx = body.halfWidthAt(y[key]) + 5;
    const cx = Math.min(CX + rx + 20, 344);
    return `<g class="tape" data-m="${key}">
      <ellipse cx="${CX}" cy="${y[key]}" rx="${rx}" ry="7"/>
      <circle cx="${cx}" cy="${y[key]}" r="11"/><text x="${cx}" y="${y[key]}">${n + 1}</text>
    </g>`;
  }).join('');
}

function highlight(key) {
  $('#measure-svg').classList.toggle('focus', !!key);
  $$('#measure-svg .tape, .measure-steps li').forEach(n => n.classList.toggle('on', n.dataset.m === key));
}

function renderResult() {
  const shape = app.state.profile.bodyShape;
  const m = app.state.profile.measurements;
  if (m) for (const [k] of MEASURES) $('#m-' + k).value = m[k] || '';
  const s = SHAPES[shape];
  $('#body-result').innerHTML = s ? `<section class="group">
    <h2>Tu silueta: ${esc(shape)}</h2>
    <p class="muted">${esc(s.desc)} Es orientativo: úsalo como guía de cortes, no como norma.</p>
    <div class="advice">
      <div><h3>Te favorece</h3><ul>${s.favor.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
      <div><h3>Con moderación</h3><ul>${s.avoid.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
    </div>
  </section>` : '';
}

async function rebuild() {
  body = await buildBody(app.state.profile);
  if ($('#measure-svg')) renderGuide();
  app.emit('body:changed', body);
  return body;
}

export default {
  async setup(a) {
    app = a;
    app.provide('body', {
      current: () => body,
      ready: () => body ? Promise.resolve(body) : rebuild(),
      svg: () => (body ? silhouette() : ''),
      VB_W, VB_H, CX,
    });
    app.on('profile:changed', rebuild);
    app.addSettings({
      title: 'Maniquí',
      render: el => {
        el.innerHTML = `<label class="field"><span>Silueta del maniquí</span>
          <select class="select" id="pref-mannequin">
            <option value="auto">Automática (según el estilo de prendas)</option>
            ${Object.entries(MODELS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}
          </select></label>`;
        const sel = $('#pref-mannequin', el);
        sel.value = app.state.profile.mannequin || 'auto';
        sel.addEventListener('change', async () => {
          await app.saveProfile({ mannequin: sel.value });
          toast('Maniquí actualizado');
        });
      },
    });
    await rebuild();
  },

  mount(v) {
    v.body.innerHTML = `
      <section class="group">
        <h2>Tus medidas</h2>
        <p class="muted">Lo más preciso y privado. Mide en centímetros con una cinta métrica.</p>
        <div class="measure-guide">
          <svg id="measure-svg" viewBox="40 20 320 420" role="img" aria-label="Esquema de dónde medir hombros, pecho, cintura y cadera"></svg>
          <div>
            <ol class="measure-steps">${MEASURES.map(([k, label, how]) => `<li data-m="${k}"><b>${label}.</b> ${how}</li>`).join('')}</ol>
            <p class="muted small">Mide en ropa interior o ajustada, delante de un espejo. La cinta paralela al suelo, pegada pero sin apretar. Respira con normalidad.</p>
          </div>
        </div>
        <div class="fields measures">
          ${MEASURES.map(([k, label], n) => `<label class="field" data-m="${k}"><span>${n + 1}. ${label} (cm)</span><input class="input tabular" id="m-${k}" type="number" min="0" step="0.5" inputmode="decimal"></label>`).join('')}
        </div>
        <div class="actions"><button type="button" id="btn-measure" class="btn btn-primary">Calcular tipo de cuerpo</button></div>
      </section>
      <div id="body-result"></div>`;
    $$('.measures input', v.body).forEach(input => {
      const key = input.closest('[data-m]').dataset.m;
      input.addEventListener('focus', () => highlight(key));
      input.addEventListener('blur', () => highlight(null));
    });
    $('#btn-measure').addEventListener('click', async () => {
      const m = Object.fromEntries(MEASURES.map(([k]) => [k, Number($('#m-' + k).value) || 0]));
      if (!m.bust || !m.waist || !m.hips) return toast('Rellena al menos pecho, cintura y cadera');
      await app.saveProfile({ measurements: m, bodyShape: classify(m) });
      renderResult();
      toast('Medidas guardadas');
    });
    renderGuide();
    renderResult();
  },
};
