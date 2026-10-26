// Qué me falta: básicos que faltan y equilibrio del armario, con reglas locales.
import { $, esc, norm } from '/core/client/dom.js';
import { CATEGORIES, GROUP, SEASONS, isNeutral, isPatterned, isSportOnly } from '/core/client/catalog.js';

let app;

function basicsFor(style) {
  // La ropa solo de deporte no cuenta como básico del día a día (una camiseta técnica negra no es «la camiseta negra»).
  const items = app.state.items.filter(i => !isSportOnly(i));
  const has = (cat, test = () => true) => items.some(i => i.category === cat && test(i));
  const colorIs = (...words) => i => words.some(w => norm(i.colors).includes(w));
  const textHas = (...words) => i => words.some(w => norm([i.name, i.material, i.colors].join(' ')).includes(w));
  const list = [
    ['Camiseta blanca', () => has('camiseta', colorIs('blanc'))],
    ['Camiseta negra o gris', () => has('camiseta', colorIs('negr', 'gris'))],
    ['Camisa blanca o azul claro', () => has('camisa', colorIs('blanc', 'azul'))],
    ['Jersey en tono neutro', () => has('jersey', isNeutral)],
    ['Vaqueros', () => has('pantalon', textHas('vaquer', 'denim', 'tejan'))],
    ['Pantalón de vestir o chino', () => has('pantalon', i => (i.formality || 2) >= 3)],
    ['Chaqueta ligera de entretiempo', () => has('chaqueta')],
    ['Abrigo de invierno', () => has('abrigo')],
    ['Zapatillas blancas', () => has('calzado', colorIs('blanc'))],
    ['Calzado formal', () => has('calzado', i => (i.formality || 2) >= 4)],
    ['Cinturón', () => has('cinturon') || has('accesorio', textHas('cintur'))],
  ];
  if (style === 'femenino') list.push(['Vestido básico', () => has('vestido')], ['Falda neutra', () => has('falda', isNeutral)]);
  if (style === 'masculino') list.push(['Americana', () => has('chaqueta', i => textHas('american', 'blazer')(i) || (i.formality || 2) >= 4)]);
  return list;
}

function render() {
  const basics = basicsFor(app.state.profile.style).map(([label, test]) => [label, test()]);
  const done = basics.filter(([, ok]) => ok).length;
  $('#gaps-count').textContent = `${done} de ${basics.length}`;
  $('#gaps-basics').innerHTML = basics.map(([label, ok]) =>
    `<li class="${ok ? 'is-ok' : ''}"><span class="mark" aria-hidden="true">${ok ? '✓' : ''}</span>${esc(label)}<span class="sr-only">${ok ? ' (lo tienes)' : ' (te falta)'}</span></li>`).join('');

  const items = app.state.items;
  if (!items.length) { $('#gaps-balance').innerHTML = '<p class="muted">Añade prendas para ver el equilibrio del armario.</p>'; return; }
  const notes = [];
  const count = g => items.filter(i => GROUP[i.category] === g).length;
  const tops = count('top') + count('mid'), bottoms = count('bottom');
  if (bottoms && tops / bottoms > 4) notes.push(`Tienes ${tops} partes de arriba y solo ${bottoms} de abajo: un pantalón o falda más multiplicaría tus combinaciones.`);
  if (tops && bottoms / tops > 2) notes.push(`Tienes más partes de abajo (${bottoms}) que de arriba (${tops}).`);
  if (!count('shoes')) notes.push('No tienes calzado registrado.');
  for (const s of SEASONS) {
    const n = items.filter(i => i.seasons?.includes(s)).length;
    if (n < 3) notes.push(`Poca ropa para ${s}: ${n} ${n === 1 ? 'prenda' : 'prendas'}.`);
  }
  if (items.filter(isNeutral).length / items.length < 0.4) notes.push('Menos del 40 % de tus prendas son neutras: más básicos neutros harán que lo de color combine mejor.');
  if (items.filter(isPatterned).length / items.length > 0.5) notes.push('Más de la mitad de tus prendas tienen estampado: cuesta combinarlas entre sí.');
  if (!items.some(i => (i.formality || 2) >= 4)) notes.push('No tienes nada formal (formalidad 4–5) para bodas o eventos.');

  const byCat = Object.entries(CATEGORIES).map(([k, v]) => [v, items.filter(i => i.category === k).length]).filter(([, n]) => n);
  $('#gaps-balance').innerHTML = `
    <dl class="counts">${byCat.map(([v, n]) => `<div><dt>${esc(v)}</dt><dd class="tabular">${n}</dd></div>`).join('')}</dl>
    ${notes.length ? `<ul class="rows">${notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : '<p>Tu armario está bastante equilibrado.</p>'}`;
}

export default {
  setup(a) {
    app = a;
    app.on('items:changed', () => $('#gaps-basics') && render());
    app.on('profile:changed', () => $('#gaps-basics') && render());
  },
  mount(v) {
    v.body.innerHTML = `
      <section class="group">
        <div class="group-title"><h2>Básicos</h2><span class="muted tabular" id="gaps-count"></span></div>
        <p class="muted">Lo que suelen tener casi todos los armarios, comprobado con tus prendas.</p>
        <ul class="basics" id="gaps-basics"></ul>
      </section>
      <section class="group">
        <h2>Equilibrio</h2>
        <p class="muted">Cuántas prendas tienes de cada tipo y qué conviene compensar.</p>
        <div id="gaps-balance"></div>
      </section>`;
    render();
  },
  show: render,
};
