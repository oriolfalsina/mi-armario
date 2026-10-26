// Guías de doblado y colgado por tipo de prenda (doblado vertical: la prenda acaba como un rectángulo que se sostiene de pie).
// Cada paso lleva un dibujo esquemático: el icono de la prenda, o un rectángulo con su línea de pliegue.
//   r: [ancho, alto] relativos · line: 'v' (pliegue vertical) o 'h' (horizontal) · stand: de pie en el cajón
import { esc } from '/core/client/dom.js';

export const FOLDING = {
  tshirt: {
    title: 'Camisetas, polos y ropa de deporte', cats: ['camiseta', 'deporte'], icon: 'tshirt',
    steps: [
      ['Extiéndela boca abajo sobre una superficie plana y alisa las arrugas con la mano.', { icon: true }],
      ['Lleva un lateral hacia el centro, a un tercio del ancho. Dobla la manga hacia fuera para que el borde quede recto.', { r: [0.66, 0.9], line: 'v' }],
      ['Repite con el otro lateral: te queda un rectángulo largo y estrecho.', { r: [0.36, 0.9] }],
      ['Dóblalo por la mitad, del cuello hacia el bajo, dejando un dedo sin llegar al borde.', { r: [0.36, 0.9], line: 'h' }],
      ['Dobla otra vez, en dos o en tres, hasta que se sostenga de pie sola.', { r: [0.36, 0.45], line: 'h' }],
      ['Guárdala de pie en el cajón, con el pliegue hacia arriba: así las ves todas de un vistazo.', { r: [0.36, 0.3], stand: true }],
    ],
  },
  shirt: {
    title: 'Camisas', cats: ['camisa'], icon: 'tshirt',
    tip: 'Las camisas de vestir y las de tejido fino están mejor colgadas. Dobla solo las informales.',
    steps: [
      ['Abrocha el primer botón y alguno más, y ponla boca abajo.', { icon: true }],
      ['Lleva un lateral hacia el centro con la manga; dobla la manga hacia abajo, pegada al borde.', { r: [0.66, 0.9], line: 'v' }],
      ['Repite con el otro lado: queda un rectángulo.', { r: [0.36, 0.9] }],
      ['Dobla en tres desde el bajo hacia el cuello.', { r: [0.36, 0.9], line: 'h' }],
      ['Guárdala de pie, con el cuello a la vista.', { r: [0.36, 0.3], stand: true }],
    ],
  },
  knit: {
    title: 'Jerséis y sudaderas', cats: ['jersey'], icon: 'tshirt',
    tip: 'El punto nunca se cuelga: con el peso se deforma, sobre todo en los hombros.',
    steps: [
      ['Extiéndelo boca abajo.', { icon: true }],
      ['Lleva un lateral al centro y dobla la manga en diagonal hacia abajo.', { r: [0.66, 0.9], line: 'v' }],
      ['Repite con el otro lado.', { r: [0.36, 0.9] }],
      ['Dóblalo en dos o en tres según lo grueso que sea: cuanto más grueso, menos pliegues.', { r: [0.36, 0.9], line: 'h' }],
      ['Guárdalo de pie o, si es muy grueso, en una pila baja.', { r: [0.4, 0.38], stand: true }],
    ],
  },
  pants: {
    title: 'Pantalones y shorts', cats: ['pantalon', 'shorts'], icon: 'pants',
    steps: [
      ['Extiéndelo con la cremallera cerrada y la parte de delante hacia arriba.', { icon: true }],
      ['Dóblalo por la mitad a lo largo, poniendo una pernera encima de la otra.', { r: [0.5, 0.95], line: 'v' }],
      ['Mete hacia dentro el pico de la entrepierna para que quede un rectángulo.', { r: [0.3, 0.95] }],
      ['Dobla el bajo hacia la cintura, dejando un dedo de margen.', { r: [0.3, 0.95], line: 'h' }],
      ['Vuelve a doblar en dos o en tres hasta que se sostenga (los shorts, con un pliegue basta).', { r: [0.3, 0.45], line: 'h' }],
      ['Guárdalo de pie en el cajón.', { r: [0.3, 0.32], stand: true }],
    ],
  },
  skirt: {
    title: 'Faldas', cats: ['falda'], icon: 'dress',
    tip: 'Las de vuelo o tejido delicado, mejor colgadas con pinzas.',
    steps: [
      ['Extiéndela boca abajo.', { icon: true }],
      ['Si tiene vuelo, dobla los laterales hacia dentro hasta formar un rectángulo.', { r: [0.6, 0.8], line: 'v' }],
      ['Dóblala en dos o en tres desde el bajo.', { r: [0.4, 0.8], line: 'h' }],
      ['Guárdala de pie.', { r: [0.4, 0.3], stand: true }],
    ],
  },
  hang: {
    title: 'Chaquetas, abrigos y vestidos', cats: ['chaqueta', 'abrigo', 'vestido'], icon: 'jacket', hang: true,
    steps: [
      ['Se cuelgan: todo lo que tiene caída o estructura está mejor en percha.', { icon: true }],
      ['Usa perchas iguales y anchas en los hombros, y abrocha el primer botón para que no se deformen.', null],
      ['Ordénalas en «línea ascendente»: a la izquierda lo más largo, pesado y oscuro; hacia la derecha, lo más corto, ligero y claro.', null],
      ['Agrupa por tipo (abrigos, chaquetas, vestidos) y deja espacio entre perchas para que respiren.', null],
    ],
  },
  accessories: {
    title: 'Bolsos y accesorios', cats: ['bolso', 'gorra', 'gafas', 'bufanda', 'guantes', 'reloj', 'anillo', 'cinturon', 'accesorio'], icon: 'bag',
    steps: [
      ['Bolsos: vacíalos, rellénalos con papel para que mantengan la forma y guárdalos de pie, uno junto a otro.', { icon: true }],
      ['Bufandas: dóblalas en un rectángulo y guárdalas de pie, como las camisetas.', { r: [0.3, 0.3], stand: true }],
      ['Cinturones: enróllalos y guárdalos de pie en una caja o cajón pequeño.', null],
      ['Guantes, gorras y gafas: cada tipo en su caja; los guantes por pares y planos.', null],
      ['Joyas y relojes: en una bandeja con separadores, a la vista.', null],
    ],
  },
  shoes: {
    title: 'Calzado', cats: ['calzado'], icon: 'shoe',
    steps: [
      ['Límpialos antes de guardarlos, también la suela.', { icon: true }],
      ['Rellena las botas y los zapatos de piel con papel para que no se marquen.', null],
      ['Guárdalos por pares, de pie o en estantes, con lo de temporada a mano y el resto más arriba.', null],
    ],
  },
};

export const foldGuideFor = cat => Object.values(FOLDING).find(g => g.cats.includes(cat)) || null;

// Dibujo esquemático de un paso (64×64).
function stepSvg(guide, shape, iconPath) {
  const base = '<svg class="fold-pic" viewBox="0 0 64 64" aria-hidden="true">';
  if (shape.icon) return `${base}<g transform="translate(14 14) scale(1.5)" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="${iconPath}"/></g></svg>`;
  const [rw, rh] = shape.r;
  const w = rw * 48, h = rh * 48, x = 32 - w / 2, y = shape.stand ? 52 - h : 32 - h / 2;
  const line = shape.line === 'v' ? `<line x1="${x + w / 2}" y1="${y - 3}" x2="${x + w / 2}" y2="${y + h + 3}"/>`
    : shape.line === 'h' ? `<line x1="${x - 3}" y1="${y + h / 2}" x2="${x + w + 3}" y2="${y + h / 2}"/>` : '';
  return `${base}<rect class="fold-cloth" x="${x}" y="${y}" width="${w}" height="${h}" rx="2"/>${line ? `<g class="fold-line">${line}</g>` : ''}${shape.stand ? '<line class="fold-floor" x1="8" y1="53" x2="56" y2="53"/>' : ''}</svg>`;
}

export function guideHtml(guide, icons) {
  return `<ol class="fold-steps">${guide.steps.map(([text, shape]) => `
    <li>${shape ? stepSvg(guide, shape, icons[guide.icon]) : '<span class="fold-pic fold-pic-empty"></span>'}<p>${esc(text)}</p></li>`).join('')}
  </ol>${guide.tip ? `<p class="fold-tip small">${esc(guide.tip)}</p>` : ''}`;
}
