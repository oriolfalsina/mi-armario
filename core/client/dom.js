// Utilidades de DOM y texto compartidas por todos los módulos.
export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// Crea un elemento a partir de HTML (el primer nodo).
export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 2600);
}

// Confirmación con un segundo toque en el mismo botón: el primero cambia el texto («Toca otra vez para…»)
// y, si no se vuelve a tocar en 4 s, el botón vuelve a su estado. Las ventanas confirm() del navegador
// no funcionan en todos los navegadores (algunos las anulan sin mostrarlas).
const confirming = new Map();

export function resetConfirm(btn) {
  const p = confirming.get(btn);
  if (!p) return;
  clearTimeout(p.timer);
  btn.innerHTML = p.html;
  btn.classList.remove('is-confirming');
  confirming.delete(btn);
}

export function confirmTap(btn, text = 'Toca otra vez para confirmar') {
  if (confirming.has(btn)) {
    resetConfirm(btn);
    return true;
  }
  confirming.set(btn, { html: btn.innerHTML, timer: setTimeout(() => resetConfirm(btn), 4000) });
  btn.textContent = text;
  btn.classList.add('is-confirming');
  return false;
}
