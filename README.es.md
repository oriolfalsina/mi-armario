# Mi Armario

**Gestor de armario 100 % local.** Fotografía tu ropa, monta looks, descubre qué te falta y ordena el armario. Tus fotos y medidas nunca salen de tu ordenador: sin cuenta, sin nube y sin IA de pago.

*[Read in English](README.md)*

## Qué hace

- **Inicio:** tu semana de looks (pasa a la siguiente con las flechas y pide al estilista que te la planifique entera): el conjunto de cada día (propuesto por el generador, elegido por ti o el que llevaste), avisos y una tarjeta ilustrada para cada sección.
- **Dos aspectos:** «Ambiente» (oscuro, con el fondo teñido por los colores de tu ropa y el menú como dock abajo) o «Clásico». Se elige en Ajustes.
- **Estilista:** chat con Claude sobre tu ropa (ver más abajo).
- **Armario:** tus prendas con foto. Recorte automático con Vision de Apple en macOS (como «Copiar sujeto»), quitar el fondo liso, limpiar restos del recorte, fotos HEIC del iPhone (en macOS) y una ficha completa de cada prenda. Hasta dos colores y etiquetas (deporte, casa, trabajo…) por prenda; filtra por color o etiqueta y ordena por color, tipo o lo que más te pones.
- **Fotos en ráfaga:** desde el móvil, haz fotos seguidas; cada una se recorta y se guarda como «Por completar», y el estilista rellena las fichas mirando las fotos.
- **«Me lo he puesto hoy»:** marca una prenda o un look entero para saber qué usas de verdad.
- **Looks:** combinaciones generadas con reglas sencillas (base neutra y una prenda protagonista) para el día a día o para cualquiera de tus etiquetas (por ejemplo, deporte), sin mezclar la ropa de deporte con la de diario, y looks guardados.
- **Probador:** vista *inventario*, donde cada tipo de pieza tiene su hueco (cabeza, torso, manos, anillos, pies…), vista flat lay y un maniquí experimental con tus medidas.
- **Maleta:** prepara un viaje por días, temporada y etiquetas: qué llevar de tu armario más la ropa interior y lo básico, como una lista que vas marcando.
- **Qué me falta:** los básicos que suele tener un armario y el equilibrio del tuyo.
- **Orden:** revisa tu armario por categorías y decide qué conservar, inspirado en el método de Marie Kondo; ve qué no te pones desde hace 6 meses, cómo colocar el armario de oscuro a claro y guías para doblar cada tipo de prenda.
- **Mi cuerpo:** tus medidas, tu tipo de cuerpo y consejos de cortes.
- **Copia de seguridad:** todo tu armario en un archivo, para recuperarlo en este u otro ordenador.
- **Desde el móvil:** activa el acceso en la red local en Ajustes y ábrela en el móvil con tu propia wifi; añádela a la pantalla de inicio como una app.

## Cómo arrancarla

Solo necesitas [Node.js](https://nodejs.org) 20 o posterior. No hay dependencias que instalar.

```bash
npm start
```

Abre http://localhost:4321. En Mac también puedes hacer doble clic en `Abrir Armario.command`.

Tus datos están en `data/` (fichas en `db.json`, fotos en `images/`) y git los ignora.

## Crear conjuntos con IA (MCP)

Opcional. `mcp/server.js` es un servidor [MCP](https://modelcontextprotocol.io) sin dependencias que deja a un asistente compatible (Claude Desktop, Claude Code…) ver tu ropa y sus fotos, tu perfil y tus looks, y guardar los conjuntos que te proponga. Usa la IA de tu propia suscripción: la app no llama a ninguna API. Si la app está apagada, el servidor la arranca en segundo plano.

Herramientas: `ver_armario`, `ver_fotos`, `ver_looks`, `guardar_look`, `completar_prenda`, `ver_plan`, `planificar_dia` y `quitar_plan`.

- **Claude Code:** abre esta carpeta y acepta el servidor `mi-armario` de `.mcp.json`.
- **Claude Desktop:** añade esto a `~/Library/Application Support/Claude/claude_desktop_config.json`, con la ruta completa de Node (`which node`) y de la carpeta:

```json
{ "mcpServers": { "mi-armario": { "command": "/ruta/a/node", "args": ["/ruta/a/Mi Armario/mcp/server.js"] } } }
```

Ten en cuenta que, al usarlo, los datos y fotos que el asistente consulte se envían a su IA.

**Dentro de la app:** el módulo «Estilista» es un chat que usa Claude Code con tu suscripción (el que trae Claude Desktop o uno instalado aparte). Claude Code se lanza sin herramientas propias: solo ve el armario a través de este MCP. La primera vez pide iniciar sesión con tu cuenta de Claude; las consultas cuentan en el uso de tu plan.

## Cómo está hecha

Sin frameworks ni compilación: Node en el servidor y módulos nativos del navegador. La estructura, los módulos y cómo crear uno nuevo están explicados en el [README en inglés](README.md#how-its-built) y en [CONTRIBUTING.md](CONTRIBUTING.md). Para empezar un módulo, copia [`docs/module-template`](docs/module-template) dentro de `modules/`.

## Licencia

[AGPL-3.0 o posterior](LICENSE). Puedes usarla, estudiarla, cambiarla y compartirla. Si distribuyes una versión modificada, o la ofreces como servicio web, tienes que publicar su código con la misma licencia.
