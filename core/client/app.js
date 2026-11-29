// Arranque de la app: carga los módulos activos, les da servicios y eventos, y monta la navegación.
//
// Contrato de un módulo (modules/<id>/client.js):
//   export default {
//     setup(app)        // opcional: ofrecer servicios (app.provide), escuchar eventos (app.on)
//     mount(view, app)  // opcional: construir su pestaña dentro de view.body (y botones en view.actions)
//     show(app)         // opcional: se llama cada vez que se abre su pestaña
//   }
import { api } from './api.js';
import { $, el, esc, toast } from './dom.js';
import { APP_NAME, BETA } from './config.js';
import { icon } from '/ui/components.js';

const listeners = new Map();
const services = new Map();

export const app = {
  name: APP_NAME,
  state: null,       // { items, looks, profile, settings } tal como lo guarda el servidor
  modules: [],       // manifiestos de todos los módulos (activos o no)
  loaded: new Map(), // id → módulo cargado
  current: null,

  on(event, fn) {
    if (!listeners.has(event)) listeners.set(event, []);
    listeners.get(event).push(fn);
  },
  emit(event, data) {
    for (const fn of listeners.get(event) || []) fn(data);
  },
  provide(name, service) { services.set(name, service); },
  use(name) { return services.get(name) || null; },

  // Aspecto: «ambiente» (por defecto) o «clasico». El fondo ambiente se tiñe con los colores de tu ropa.
  get theme() { return this.state?.settings?.theme || 'ambiente'; },
  async setTheme(theme) {
    this.state.settings = await api('PUT', '/api/settings', { theme });
    applyTheme();
  },

  // Secciones que cualquier módulo puede añadir a Ajustes.
  settingsSections: [],
  addSettings(section) { this.settingsSections.push(section); },

  async saveProfile(patch) {
    this.state.profile = await api('PUT', '/api/profile', patch);
    this.emit('profile:changed', this.state.profile);
  },

  item(id) { return this.state.items.find(i => i.id === id); },

  show(id) {
    if (!this.loaded.has(id) || !$('#view-' + id)) return;
    this.current = id;
    document.querySelectorAll('.view').forEach(v => { v.hidden = v.id !== 'view-' + id; });
    document.querySelectorAll('.nav-item').forEach(a => a.toggleAttribute('aria-current', a.dataset.id === id));
    if (location.hash !== '#/' + id) history.replaceState(null, '', '#/' + id);
    this.loaded.get(id).show?.(this);
    window.scrollTo(0, 0);
  },
};

// Activos = no desactivados y con todas sus dependencias activas. Orden: dependencias primero.
function resolve(list) {
  const byId = new Map(list.map(m => [m.id, m]));
  const active = new Set(list.filter(m => m.enabled).map(m => m.id));
  let changed = true;
  while (changed) {
    changed = false;
    for (const id of active) {
      if ((byId.get(id).requires || []).some(r => !active.has(r))) { active.delete(id); changed = true; }
    }
  }
  const ordered = [];
  const visit = id => {
    if (ordered.includes(id)) return;
    (byId.get(id).requires || []).forEach(visit);
    ordered.push(id);
  };
  list.filter(m => active.has(m.id)).forEach(m => visit(m.id));
  return ordered.map(id => byId.get(id));
}

function loadStyle(href) {
  document.head.append(el(`<link rel="stylesheet" href="${href}">`));
}

// «Acerca de»: logo, versión, licencia y créditos (botón «i» de la navegación).
function buildAbout() {
  const { version, author, license } = app.about;
  const btn = $('#about-btn');
  btn.innerHTML = `${icon('info')}<span class="tabular">v${esc(version)}${BETA ? ' beta' : ''}</span>`;
  const sheet = el(`<dialog class="sheet about-sheet" aria-labelledby="about-title">
    <div class="about">
      <img class="about-logo" src="/ui/logo.svg" alt="">
      <h2 id="about-title">${esc(APP_NAME)}</h2>
      <p class="muted tabular">Versión ${esc(version)}${BETA ? ' (prueba)' : ''}</p>
      ${BETA ? '<p class="about-beta">Versión de prueba: no la compartas. Si algo falla o se te ocurre una mejora, díselo a quien te la envió.</p>' : ''}
      <p>Tu armario, tus looks y tu orden, 100 % en tu ordenador: sin cuenta, sin nube y sin IA de pago.</p>
      <dl class="about-facts">
        <div><dt>Módulos activos</dt><dd class="tabular">${app.modules.filter(m => m.enabled).length} de ${app.modules.length}</dd></div>
        <div><dt>Licencia</dt><dd>${esc(license)}</dd></div>
        <div><dt>Tus datos</dt><dd>Solo en este ordenador</dd></div>
      </dl>
      <p class="about-credit">Hecho con cariño por <b>${esc(author)}</b></p>
      <button type="button" class="btn btn-primary btn-block" data-close>Cerrar</button>
    </div>
  </dialog>`);
  document.body.append(sheet);
  btn.addEventListener('click', () => sheet.showModal());
  sheet.querySelector('[data-close]').addEventListener('click', () => sheet.close());
  sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });
  // Para curiosos que abren la consola.
  console.log(`%c${APP_NAME} v${version}%c · hecho por ${author} · ${license}`, 'font-weight:700;color:#0066D6', 'color:inherit');
}

function applyTheme() {
  const root = document.documentElement;
  root.dataset.theme = app.theme;
  try { localStorage.setItem('mi-armario:tema', app.theme); } catch {}
  const swatches = (app.state.items || []).map(i => i.swatch).filter(Boolean);
  for (let k = 0; k < 5; k++) root.style.setProperty(`--amb-${k + 1}`, swatches[(k * 7) % swatches.length] || '#26352d');
}
app.on('items:changed', () => applyTheme());

async function boot() {
  document.title = APP_NAME;
  [app.state, app.modules, app.about] = await Promise.all([api('GET', '/api/state'), api('GET', '/api/modules'), api('GET', '/api/about')]);
  applyTheme();
  $('#brand').innerHTML = `<img class="brand-logo" src="/ui/logo.svg" alt="">${esc(APP_NAME)}`;
  buildAbout();
  const active = resolve(app.modules);

  for (const m of active) {
    try {
      const mod = (await import(`/modules/${m.id}/client.js`)).default;
      if (m.style !== false) loadStyle(`/modules/${m.id}/style.css`);
      app.loaded.set(m.id, mod);
    } catch (e) {
      console.error(`No se pudo cargar el módulo ${m.id}`, e);
    }
  }
  for (const m of active) await app.loaded.get(m.id)?.setup?.(app);

  const tabs = active.filter(m => m.tab && app.loaded.has(m.id)).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  for (const m of tabs) {
    const view = el(`<section class="view" id="view-${m.id}" hidden>
      <header class="view-head"><h1>${esc(m.name)}</h1><div class="view-actions"></div></header>
      <div class="view-body"></div>
    </section>`);
    $('#views').append(view);
    $('#nav-list').append(el(`<li><a class="nav-item" href="#/${m.id}" data-id="${m.id}">${icon(m.icon)}<span>${esc(m.name)}</span></a></li>`));
    await app.loaded.get(m.id).mount?.({ el: view, body: view.querySelector('.view-body'), actions: view.querySelector('.view-actions') }, app);
  }

  window.addEventListener('hashchange', () => app.show(location.hash.slice(2)));
  app.show(tabs.some(t => '#/' + t.id === location.hash) ? location.hash.slice(2) : tabs[0]?.id);
}

boot().catch(e => {
  console.error(e);
  toast('No se pudo arrancar la app: ' + e.message);
});
