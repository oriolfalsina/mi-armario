// Eventos entre módulos del servidor (p. ej. «item:deleted» para que Looks limpie sus referencias).
const listeners = new Map();

export const events = {
  on(name, fn) {
    if (!listeners.has(name)) listeners.set(name, []);
    listeners.get(name).push(fn);
  },
  emit(name, data) {
    for (const fn of listeners.get(name) || []) fn(data);
  },
};
