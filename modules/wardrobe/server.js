// Armario: alta, edición y borrado de prendas.
export function register({ router, db, save, newId, readJson, saveImage, deleteImage, events, HttpError }) {
  const find = id => {
    const item = db.items.find(i => i.id === id);
    if (!item) throw new HttpError(404, 'Prenda no encontrada');
    return item;
  };

  router.post('/api/items', async ({ req, res }) => {
    const body = await readJson(req);
    const item = {
      id: newId(),
      name: body.name || 'Prenda sin nombre',
      // Las fotos en ráfaga llegan sin ficha («por completar») y pueden no tener categoría aún.
      category: body.category || (body.draft ? '' : 'camiseta'),
      draft: !!body.draft,
      colors: body.colors || '', pattern: body.pattern || '', material: body.material || '',
      seasons: body.seasons || [], formality: Number(body.formality) || 2,
      brand: body.brand || '', notes: body.notes || '', favorite: false,
      image: body.image ? await saveImage(body.image) : null,
      anchors: body.anchors || null, tags: body.tags || [], swatch: body.swatch || null, wears: [],
      createdAt: new Date().toISOString(),
    };
    db.items.unshift(item);
    await save();
    res.writeHead(201, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(item));
  });

  router.put('/api/items/:id', async ({ req, params }) => {
    const item = find(params.id);
    const { id: _id, image, createdAt: _c, ...rest } = await readJson(req);
    Object.assign(item, rest);
    if (image && image.startsWith('data:')) {
      await deleteImage(item.image);
      item.image = await saveImage(image);
    }
    await save();
    return item;
  });

  router.delete('/api/items/:id', async ({ params }) => {
    const item = find(params.id);
    db.items = db.items.filter(i => i !== item);
    events.emit('item:deleted', item.id);
    await deleteImage(item.image);
    await save();
  });
}
