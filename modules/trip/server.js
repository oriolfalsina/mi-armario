// Maleta: listas de viaje guardadas en db.trips. Cada lista lleva prendas del armario y extras (ropa interior…).
export function register({ router, db, save, newId, readJson, events, HttpError }) {
  db.trips ||= [];

  // Si se borra una prenda, desaparece de las maletas.
  events.on('item:deleted', id => db.trips.forEach(t => { t.list = t.list.filter(e => e.itemId !== id); }));

  const find = id => {
    const trip = db.trips.find(t => t.id === id);
    if (!trip) throw new HttpError(404, 'Maleta no encontrada');
    return trip;
  };

  router.post('/api/trips', async ({ req }) => {
    const { name, days, season, tags, list } = await readJson(req);
    const trip = { id: newId(), name: name || 'Viaje', days: Number(days) || 1, season: season || '', tags: tags || [], list: list || [], createdAt: new Date().toISOString() };
    db.trips.unshift(trip);
    await save();
    return trip;
  });

  router.put('/api/trips/:id', async ({ req, params }) => {
    const trip = find(params.id);
    const { name, list } = await readJson(req);
    if (name) trip.name = name;
    if (list) trip.list = list;
    await save();
    return trip;
  });

  router.delete('/api/trips/:id', async ({ params }) => {
    db.trips = db.trips.filter(t => t.id !== params.id);
    await save();
  });
}
