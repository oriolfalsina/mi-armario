// Ajustes: preferencias, secciones que añaden otros módulos y activación de módulos.
import { $, $$, esc, el, toast } from '/core/client/dom.js';
import { api } from '/core/client/api.js';
import { icon } from '/ui/components.js';

let app;

function renderModules() {
  const byId = new Map(app.modules.map(m => [m.id, m]));
  $('#settings-modules').innerHTML = app.modules.map(m => {
    const needs = (m.requires || []).map(r => byId.get(r)?.name || r);
    const missing = (m.requires || []).filter(r => !byId.get(r)?.enabled);
    return `<li class="module-row">
      <span class="module-icon">${icon(m.icon)}</span>
      <div class="module-text">
        <p><b>${esc(m.name)}</b> <span class="muted small tabular">v${esc(m.version || '1.0.0')}</span></p>
        <p class="muted small">${esc(m.description || '')}${needs.length ? ` Necesita: ${needs.map(esc).join(', ')}.` : ''}
          ${m.enabled && missing.length ? `<b class="warn">No se carga hasta que actives: ${missing.map(r => esc(byId.get(r)?.name || r)).join(', ')}.</b>` : ''}</p>
      </div>
      <label class="switch" title="${m.core ? 'Módulo básico: siempre activo' : 'Activar o desactivar'}">
        <input type="checkbox" role="switch" data-module="${m.id}" ${m.enabled ? 'checked' : ''} ${m.core ? 'disabled' : ''} aria-label="${esc(m.name)}">
        <span aria-hidden="true"></span>
      </label>
    </li>`;
  }).join('');
}

export default {
  setup(a) { app = a; },

  mount(v) {
    v.body.innerHTML = `
      <section class="group">
        <h2>Preferencias</h2>
        <p class="muted">Se usan para los básicos de «Qué me falta» y la silueta automática del maniquí.</p>
        <label class="field"><span>Aspecto</span>
          <select class="select" id="pref-theme">
            <option value="ambiente">Ambiente (oscuro, menú abajo)</option>
            <option value="clasico">Clásico</option>
          </select>
        </label>
        <label class="field"><span>Estilo de prendas</span>
          <select class="select" id="pref-style">
            <option value="neutro">Neutro / unisex</option>
            <option value="femenino">Femenino</option>
            <option value="masculino">Masculino</option>
          </select>
        </label>
        <fieldset class="field pref-days"><legend>Días de ir arreglado</legend>
          <div id="pref-dressup">${['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'].map((d, k) =>
            `<label class="check"><input type="checkbox" value="${(k + 1) % 7}">${d[0].toUpperCase() + d.slice(1, 3)}</label>`).join('')}</div>
          <p class="muted small">Esos días, Inicio y el estilista proponen camisa o algo más arreglado.</p>
        </fieldset>
        <label class="field"><span>Tus costumbres al vestir</span>
          <textarea class="textarea" id="pref-habits" rows="3" placeholder="Por ejemplo: los viernes siempre voy de camisa; no me gusta llevar negro con marrón…"></textarea>
        </label>
        <div id="settings-sections" class="stack"></div>
      </section>
      <section class="group">
        <h2>Módulos</h2>
        <p class="muted">Cada pestaña es un módulo independiente. Desactiva los que no uses; los cambios se aplican al recargar.</p>
        <ul class="rows" id="settings-modules"></ul>
        <div class="actions" id="settings-reload" hidden><button type="button" class="btn btn-primary">Recargar para aplicar</button></div>
      </section>
      <section class="group">
        <h2>Usar desde el móvil</h2>
        <p class="muted">Abre la app en el iPhone o en otro dispositivo conectado a tu misma wifi, para hacer las fotos con el móvil o marcar lo que te pones. Sigue sin salir nada a internet.</p>
        <div class="setting-row">
          <span>Acceso desde la red local</span>
          <label class="switch"><input type="checkbox" role="switch" id="lan-toggle" aria-label="Acceso desde la red local"><span aria-hidden="true"></span></label>
        </div>
        <div id="lan-info"></div>
      </section>
      <section class="group">
        <h2>Copia de seguridad</h2>
        <p class="muted">Guarda todo tu armario (fichas, looks, medidas y fotos) en un solo archivo, y recupéralo en este u otro ordenador.</p>
        <div class="actions">
          <a class="btn btn-primary" href="/api/backup" download>Descargar copia</a>
          <label class="btn">Restaurar desde archivo<input type="file" id="backup-file" accept=".json,application/json" hidden></label>
        </div>
        <div class="backup-confirm" id="backup-confirm" hidden>
          <p></p>
          <div class="actions"><button type="button" class="btn btn-danger" id="backup-go">Restaurar y sustituir todo</button><button type="button" class="btn" id="backup-cancel">Cancelar</button></div>
        </div>
        <p class="muted small">Restaurar sustituye todo lo actual. Antes, lo que tengas se guarda en <code>data/backups/</code> por si necesitas volver atrás.</p>
      </section>
      <section class="group">
        <h2>Tus datos</h2>
        <p class="muted">Todo se guarda solo en este ordenador, en la carpeta <code>data/</code> de la app: las fichas en <code>db.json</code> y las fotos en <code>images/</code>. Nada sale a internet.</p>
      </section>`;

    const theme = $('#pref-theme');
    theme.value = app.theme;
    theme.addEventListener('change', async () => {
      await app.setTheme(theme.value);
      toast('Aspecto cambiado');
    });

    // Días arreglados (0 = domingo … 6 = sábado, como Date.getDay) y costumbres en texto libre para el estilista.
    const dressUp = new Set(app.state.profile.dressUpDays || []);
    const dayBoxes = () => [...document.querySelectorAll('#pref-dressup input')];
    dayBoxes().forEach(cb => { cb.checked = dressUp.has(Number(cb.value)); });
    $('#pref-dressup').addEventListener('change', async () => {
      await app.saveProfile({ dressUpDays: dayBoxes().filter(cb => cb.checked).map(cb => Number(cb.value)) });
      toast('Preferencias guardadas');
    });
    const habits = $('#pref-habits');
    habits.value = app.state.profile.habits || '';
    habits.addEventListener('change', async () => {
      await app.saveProfile({ habits: habits.value.trim() });
      toast('Preferencias guardadas');
    });

    const style = $('#pref-style');
    style.value = app.state.profile.style || 'neutro';
    style.addEventListener('change', async () => {
      await app.saveProfile({ style: style.value });
      toast('Preferencias guardadas');
    });

    for (const s of app.settingsSections) {
      const box = el('<div class="settings-section"></div>');
      $('#settings-sections').append(box);
      s.render(box, app);
    }

    renderModules();
    $('#settings-modules').addEventListener('change', async e => {
      const id = e.target.dataset.module;
      if (!id) return;
      app.modules = await api('PUT', '/api/modules/' + id, { enabled: e.target.checked });
      renderModules();
      $('#settings-reload').hidden = false;
    });
    $('#settings-reload button').addEventListener('click', () => location.reload());

    const renderLan = info => {
      $('#lan-toggle').checked = info.lan;
      // QR de la dirección con IP (la que mejor abre cualquier móvil); si no hay, la del nombre del Mac.
      const qrIndex = info.urls.length > 1 ? 1 : 0;
      $('#lan-info').innerHTML = info.lan ? `
        <div class="lan-qr">
          <img src="/api/network/qr/${qrIndex}?t=${Date.now()}" alt="Código QR para abrir Mi Armario en el móvil" width="180" height="180">
          <ol class="lan-steps">
            <li>Conecta el móvil a la misma wifi que este ordenador.</li>
            <li>Apunta con la cámara al código QR, o abre en Safari: ${info.urls.map(u => `<code class="lan-url">${esc(u)}</code>`).join(' o ')}</li>
            <li>Para tenerla como una app: botón Compartir → «Añadir a pantalla de inicio».</li>
          </ol>
        </div>
        <p class="muted small">Cualquiera conectado a tu wifi podría abrirla: desactívalo en redes públicas. La primera vez, el Mac puede preguntar si permites conexiones entrantes a «node»: pulsa Permitir.</p>` : '';
    };
    api('GET', '/api/network').then(renderLan).catch(() => {});
    // Fuera de macOS no hay generador de QR: queda la dirección escrita.
    $('#lan-info').addEventListener('error', e => { if (e.target.matches('.lan-qr img')) e.target.remove(); }, true);
    $('#lan-toggle').addEventListener('change', async e => {
      renderLan(await api('PUT', '/api/network', { lan: e.target.checked }));
      toast(e.target.checked ? 'Acceso desde el móvil activado' : 'Acceso desde el móvil desactivado');
    });

    // Restaurar se confirma en la propia página (las ventanas confirm() no funcionan en todos los navegadores).
    let backupFile = null;
    $('#backup-file').addEventListener('change', e => {
      backupFile = e.target.files[0];
      e.target.value = '';
      if (!backupFile) return;
      $('#backup-confirm p').textContent = `¿Restaurar «${backupFile.name}»? Se sustituirá todo tu armario actual; antes se guarda una copia en data/backups/.`;
      $('#backup-confirm').hidden = false;
    });
    $('#backup-cancel').addEventListener('click', () => { backupFile = null; $('#backup-confirm').hidden = true; });
    $('#backup-go').addEventListener('click', async () => {
      const file = backupFile;
      $('#backup-confirm').hidden = true;
      if (!file) return;
      toast('Restaurando…');
      const r = await fetch('/api/backup', { method: 'POST', body: file });
      const j = await r.json();
      if (!r.ok) return toast(j.error || 'No se pudo restaurar');
      toast(`Restaurado: ${j.items} prendas y ${j.images} fotos`);
      setTimeout(() => location.reload(), 1200);
    });
  },
};
