// Mi Armario — arranque: `node server.js` y abre http://localhost:4321
const [major] = process.versions.node.split('.').map(Number);
if (major < 20) {
  console.error(`Mi Armario necesita Node.js 20 o posterior (tienes ${process.versions.node}). Descarga la versión LTS en https://nodejs.org`);
  process.exit(1);
}

const { start } = await import('./core/server/app.js');
start();
