// Parte de servidor (opcional). Declárala en module.json con "server": "server.js".
// Guarda tus datos en su propio apartado de la base de datos: db.example.
export function register({ router, db, save, readJson }) {
  db.example ||= { notes: [] };

  router.get('/api/example', () => db.example);

  router.post('/api/example', async ({ req }) => {
    const { text } = await readJson(req);
    db.example.notes.push({ text, at: new Date().toISOString() });
    await save();
    return db.example;
  });
}
