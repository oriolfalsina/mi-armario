// Estilista: chat con Claude sobre tu ropa. Las propuestas («LOOK: nombre | ids») se ven como tarjetas con fotos.
import { $, esc, toast } from '/core/client/dom.js';
import { api } from '/core/client/api.js';
import { inventory, attachInventory, itemDetails, icon } from '/ui/components.js';

let app;
let chat = { sessionId: null, messages: [] }; // messages: { role: 'user' | 'assistant', text }
let busy = null; // AbortController de la respuesta en curso

const STORE = 'mi-armario:estilista';
const load = () => { try { Object.assign(chat, JSON.parse(localStorage.getItem(STORE)) || {}); } catch {} };
const persist = () => { try { localStorage.setItem(STORE, JSON.stringify(chat)); } catch {} };

const SUGGESTIONS = [
  '¿Qué me pongo hoy?',
  'Un look para una cena con la chaqueta aviador',
  'Tres conjuntos para ir a trabajar esta semana',
  '¿Qué prenda me falta para sacar más partido a mi ropa?',
];
const TOOL_TEXT = {
  ver_armario: 'Mirando tu armario…', ver_fotos: 'Mirando las fotos…', ver_looks: 'Repasando tus looks…', guardar_look: 'Guardando el look…',
  completar_prenda: 'Rellenando fichas…', ver_plan: 'Mirando tu semana…', planificar_dia: 'Planificando…', quitar_plan: 'Quitando un día…',
};

// ── Texto: markdown sencillo y tarjetas de look ────────────────────────────────

const inline = s => esc(s)
  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<em>$2</em>')
  .replace(/`([^`]+)`/g, '<code>$1</code>');

const LOOK_LINE = /^\s*\**LOOK:\**\s*(.+?)\s*\|\s*(.+?)\s*$/i;

function lookCard(name, ids) {
  const items = ids.map(id => app.item(id)).filter(Boolean);
  if (!items.length) return '';
  const data = esc(JSON.stringify({ name, ids: items.map(i => i.id) }));
  return `<article class="chat-look" data-look="${data}">
    <header class="chat-look-head"><h3>${esc(name)}</h3><div class="look-actions">
      ${app.use('tryon') ? '<button type="button" class="btn btn-sm" data-try>Probar</button>' : ''}
      <button type="button" class="btn btn-sm btn-primary" data-save>Guardar</button>
    </div></header>
    <div class="look-preview look-inventory">${inventory(items, { silhouette: app.use('body')?.current()?.url })}</div>
    <div class="look-detail"></div>
    <p class="small muted">${items.map(i => esc(i.name)).join(' · ')}</p>
  </article>`;
}

function render(text) {
  const out = [];
  let list = null;
  const closeList = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    const look = line.match(LOOK_LINE);
    if (look) { closeList(); out.push(lookCard(look[1].replace(/\*+/g, ''), look[2].split(/[,\s]+/).filter(Boolean))); continue; }
    const bullet = line.match(/^\s*[-*•]\s+(.*)/), num = line.match(/^\s*\d+[.)]\s+(.*)/);
    if (bullet || num) {
      const tag = bullet ? 'ul' : 'ol';
      if (list !== tag) { closeList(); out.push(`<${tag}>`); list = tag; }
      out.push(`<li>${inline((bullet || num)[1])}</li>`);
      continue;
    }
    closeList();
    if (!line.trim()) continue;
    const heading = line.match(/^#{1,4}\s+(.*)/);
    out.push(heading ? `<p><strong>${inline(heading[1])}</strong></p>` : `<p>${inline(line)}</p>`);
  }
  closeList();
  return out.join('');
}

// ── Pantalla ───────────────────────────────────────────────────────────────────

function bubble(m) {
  return m.role === 'user'
    ? `<div class="chat-msg is-user"><p>${esc(m.text)}</p></div>`
    : `<div class="chat-msg is-assistant">${render(m.text) || '<p class="muted">…</p>'}</div>`;
}

function renderLog() {
  const log = $('#chat-log');
  log.innerHTML = chat.messages.length
    ? chat.messages.map(bubble).join('')
    : `<div class="chat-empty">
        <p class="muted">Pregúntame qué ponerte, pídeme looks para una ocasión o qué te falta. Miro tu armario y tus fotos antes de responder.</p>
        <div class="chat-suggestions">${(app.state.items.some(i => i.draft) ? ['Completa las prendas por completar', ...SUGGESTIONS] : SUGGESTIONS).map(s => `<button type="button" class="tag-chip" data-suggest="${esc(s)}">${esc(s)}</button>`).join('')}</div>
      </div>`;
  log.scrollTop = log.scrollHeight;
}

function setBusy(on, status = '') {
  $('#chat-status').textContent = status;
  $('#chat-status').hidden = !on;
  $('#chat-send').hidden = on;
  $('#chat-stop').hidden = !on;
}

async function send(text) {
  text = text.trim();
  if (!text || busy) return;
  $('#chat-input').value = '';
  chat.messages.push({ role: 'user', text }, { role: 'assistant', text: '' });
  const reply = chat.messages.at(-1);
  renderLog();
  setBusy(true, 'Pensando…');
  busy = new AbortController();
  let savedLook = false, editedItems = false, editedPlan = false;
  try {
    const res = await fetch('/api/stylist/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: busy.signal,
      body: JSON.stringify({ message: text, sessionId: chat.sessionId }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Error ${res.status}`);
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const ev = JSON.parse(buf.slice(0, i));
        buf = buf.slice(i + 1);
        if (ev.type === 'text') {
          if (ev.newTurn && reply.text && !reply.text.endsWith('\n\n')) reply.text += '\n\n';
          reply.text += ev.text;
          setBusy(true, 'Escribiendo…');
          $('#chat-log .chat-msg:last-child').outerHTML = bubble(reply);
          $('#chat-log').scrollTop = $('#chat-log').scrollHeight;
        } else if (ev.type === 'tool') {
          setBusy(true, TOOL_TEXT[ev.name] || 'Consultando…');
          if (ev.name === 'guardar_look') savedLook = true;
          if (ev.name === 'completar_prenda') editedItems = true;
          if (ev.name === 'planificar_dia' || ev.name === 'quitar_plan') editedPlan = true;
        } else if (ev.type === 'error') {
          reply.text += `${reply.text ? '\n\n' : ''}No he podido responder: ${ev.message}`;
        } else if (ev.type === 'done') {
          chat.sessionId = ev.sessionId || chat.sessionId;
        }
      }
    }
  } catch (e) {
    if (e.name !== 'AbortError') reply.text += `${reply.text ? '\n\n' : ''}No he podido responder: ${e.message}`;
  } finally {
    busy = null;
    if (!reply.text) chat.messages.splice(-2, 2); // cancelado antes de empezar: fuera la pregunta vacía
    persist();
    renderLog();
    setBusy(false);
    // Si Claude ha guardado un look, la pestaña Looks lo muestra sin recargar.
    if (savedLook || editedItems || editedPlan) {
      const fresh = await api('GET', '/api/state');
      if (savedLook) { app.state.looks = fresh.looks; app.emit('looks:changed'); }
      if (editedItems) { app.state.items = fresh.items; app.emit('items:changed'); }
      if (editedPlan) { app.state.plan = fresh.plan; app.emit('looks:changed'); }
    }
  }
}

// Sin Claude Code o sin sesión: explica qué hacer.
async function checkStatus() {
  const box = $('#chat-setup');
  let s;
  try { s = await api('GET', '/api/stylist/status'); } catch { s = { found: false }; }
  $('#chat-main').hidden = !(s.found && s.loggedIn);
  box.hidden = s.found && s.loggedIn;
  if (box.hidden) return;
  box.innerHTML = !s.found
    ? `<h2>Falta Claude Code</h2>
       <p>El estilista usa Claude Code con tu suscripción de Claude (sin pagar API aparte). Instala la app de escritorio de Claude o Claude Code y vuelve aquí.</p>
       <div class="actions"><a class="btn btn-primary" href="https://claude.com/download" target="_blank" rel="noopener">Descargar Claude</a><button type="button" class="btn" data-recheck>Comprobar de nuevo</button></div>`
    : `<h2>Inicia sesión una vez</h2>
       <p>Se abrirá una ventana y el navegador: entra con tu cuenta de Claude y acepta. Las consultas cuentan en el uso de tu plan.</p>
       <div class="actions"><button type="button" class="btn btn-primary" data-login>Iniciar sesión</button><button type="button" class="btn" data-recheck>Ya he iniciado sesión</button></div>`;
}

export default {
  setup(a) {
    app = a;
    load();
    // Otros módulos pueden abrir el chat con una pregunta (p. ej. «completa las prendas nuevas»).
    app.provide('stylist', {
      ask(text) {
        app.show('stylist');
        if ($('#chat-main')?.hidden) { toast('Inicia sesión en el estilista para que pueda ayudarte.'); return; }
        send(text);
      },
    });
  },

  mount(v) {
    v.actions.innerHTML = `<button type="button" class="btn btn-sm" id="chat-new">Nueva conversación</button>`;
    v.body.innerHTML = `
      <section class="group" id="chat-setup" hidden></section>
      <section class="group chat" id="chat-main" hidden>
        <div class="chat-log" id="chat-log" aria-live="polite"></div>
        <form class="chat-composer" id="chat-form">
          <p class="chat-status small muted" id="chat-status" hidden></p>
          <textarea id="chat-input" class="textarea" rows="2" placeholder="Escribe al estilista…" aria-label="Mensaje para el estilista"></textarea>
          <button type="submit" class="btn btn-primary" id="chat-send">Enviar</button>
          <button type="button" class="btn" id="chat-stop" hidden>Parar</button>
        </form>
        <p class="small muted chat-note">Claude ve tus prendas, fotos, medidas y looks solo cuando se lo preguntas, y cuenta en el uso de tu plan.</p>
      </section>`;

    $('#chat-new').addEventListener('click', () => {
      busy?.abort();
      chat = { sessionId: null, messages: [] };
      persist();
      renderLog();
    });
    $('#chat-form').addEventListener('submit', e => { e.preventDefault(); send($('#chat-input').value); });
    $('#chat-input').addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(e.target.value); }
    });
    $('#chat-stop').addEventListener('click', () => busy?.abort());

    attachInventory(v.body, id => app.item(id), {
      onSelect: (item, slot) => { slot.closest('.chat-look').querySelector('.look-detail').innerHTML = itemDetails(item); },
    });
    v.body.addEventListener('click', async e => {
      const t = e.target.closest('button');
      if (!t) return;
      if (t.dataset.suggest) return send(t.dataset.suggest);
      if (t.dataset.recheck !== undefined) return checkStatus();
      if (t.dataset.login !== undefined) {
        await api('POST', '/api/stylist/login');
        return toast('Termina el inicio de sesión en el navegador y pulsa «Ya he iniciado sesión».');
      }
      const card = t.closest('.chat-look');
      if (!card) return;
      const { name, ids } = JSON.parse(card.dataset.look);
      if (t.dataset.try !== undefined) return app.use('tryon')?.open(ids);
      if (t.dataset.save !== undefined) {
        await app.use('looks').save({ name, itemIds: ids, why: 'Propuesto por el estilista' });
        t.disabled = true;
        t.textContent = 'Guardado';
        toast(`Look guardado: «${name}»`);
      }
    });
    renderLog();
    checkStatus();
  },

  show() {
    if ($('#chat-main')?.hidden) checkStatus();
    renderLog();
  },
};
