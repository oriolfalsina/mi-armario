// Plantilla de módulo: copia esta carpeta a modules/<id>/ y cambia lo que necesites.
import { $, esc } from '/core/client/dom.js';
import { itemTile, emptyState } from '/ui/components.js';

let app;

function render() {
  const items = app.state.items;
  $('#example-list').innerHTML = items.length
    ? items.map(i => itemTile(i)).join('')
    : emptyState('Aún no hay prendas', 'Añade alguna en el Armario.');
  $('#example-count').textContent = `${items.length} prendas`;
}

export default {
  // Se llama una vez al arrancar: ofrece servicios, usa los de otros módulos y escucha eventos.
  setup(a) {
    app = a;
    app.on('items:changed', () => $('#example-list') && render());
  },

  // Construye la pestaña. view.body es el contenido; view.actions, los botones de la cabecera.
  mount(view) {
    view.body.innerHTML = `
      <section class="group">
        <h2>Hola desde ${esc(app.name)}</h2>
        <p class="muted" id="example-count"></p>
      </section>
      <div class="grid" id="example-list" style="margin-top: 16px"></div>`;
    render();
  },

  // Se llama cada vez que se abre la pestaña.
  show: render,
};
