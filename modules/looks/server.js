// Looks: combinaciones guardadas (con la colocación del probador, si la hay).
export function register({ router, db, save, newId, readJson, events, HttpError }) {
  db.looks ||= [];

  // Si se borra una prenda, desaparece de los looks.
  events.on('item:deleted', id => {
    db.looks.forEach(l => {
      l.itemIds = l.itemIds.filter(x => x !== id);
      if (l.layout) delete l.layout[id];
    });
  });

  router.post('/api/looks', async ({ req }) => {
    const body = await readJson(req);
    const look = {
      id: newId(), name: body.name || 'Look', itemIds: body.itemIds || [], layout: body.layout || null,
      why: body.why || '', createdAt: new Date().toISOString(),
    };
    db.looks.unshift(look);
    await save();
    return look;
  });

  router.put('/api/looks/:id', async ({ req, params }) => {
    const look = db.looks.find(l => l.id === params.id);
    if (!look) throw new HttpError(404, 'Look no encontrado');
    const { name, itemIds, layout } = await readJson(req);
    Object.assign(look, { name: name || look.name, itemIds: itemIds || look.itemIds, layout: layout ?? look.layout });
    await save();
    return look;
  });

  router.delete('/api/looks/:id', async ({ params }) => {
    db.looks = db.looks.filter(l => l.id !== params.id);
    await save();
  });
}
