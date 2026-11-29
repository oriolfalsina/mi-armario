// Inicio: plan de looks por día (fecha YYYY-MM-DD → prendas).
export function register({ router, db, save, readJson, events, HttpError }) {
  db.plan ||= {};
  const DATE = /^\d{4}-\d{2}-\d{2}$/;

  // Si se borra una prenda, desaparece de los días planificados.
  events.on('item:deleted', id => {
    for (const [date, day] of Object.entries(db.plan)) {
      day.itemIds = day.itemIds.filter(x => x !== id);
      if (!day.itemIds.length) delete db.plan[date];
    }
  });

  router.put('/api/plan/:date', async ({ req, params }) => {
    if (!DATE.test(params.date)) throw new HttpError(400, 'Fecha no válida');
    const { itemIds, name, why } = await readJson(req);
    if (!Array.isArray(itemIds) || !itemIds.length) throw new HttpError(400, 'Faltan prendas');
    db.plan[params.date] = { itemIds: itemIds.filter(id => db.items.some(i => i.id === id)), ...(name && { name }), ...(why && { why }) };
    await save();
    return db.plan[params.date];
  });

  router.delete('/api/plan/:date', async ({ params }) => {
    delete db.plan[params.date];
    await save();
  });
}
