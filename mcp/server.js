#!/usr/bin/env node
// Servidor MCP de Mi Armario: deja que una IA conectada por MCP (p. ej. Claude con tu suscripción)
// vea tu ropa y guarde looks. Habla con la app por su API local y la arranca si está apagada.
// Sin dependencias: JSON-RPC por stdin/stdout, un mensaje por línea. Nada sale de tu ordenador
// salvo lo que el cliente MCP envíe a su IA.
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs/promises';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { CATEGORIES, GROUP, SEASONS, tagsOf, tagLabel } from '../core/client/catalog.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 4321);
const BASE = `http://127.0.0.1:${PORT}`;
const run = promisify(execFile);
const { version } = JSON.parse(await fs.readFile(path.join(ROOT, 'package.json'), 'utf8'));

const LAYERS = {
  top: 'base (camiseta, camisa)', mid: 'intermedia (jersey, sudadera: va encima de la base)', outer: 'exterior (chaqueta, abrigo)',
  bottom: 'abajo (pantalón, falda, shorts)', onepiece: 'pieza única (vestido, mono: sustituye arriba y abajo)',
  shoes: 'calzado', accessory: 'accesorio',
};
const FORMALITY = ['', 'muy casual', 'casual', 'arreglado', 'formal', 'muy formal'];

// ── Conexión con la app ────────────────────────────────────────────────────────

async function api(method, url, body) {
  const res = await fetch(BASE + url, {
    method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`La app respondió ${res.status}: ${await res.text()}`);
  return res.headers.get('content-type')?.includes('json') ? res.json() : res.arrayBuffer();
}

// Si la app está apagada, la arranca en segundo plano (sin abrir el navegador) y espera a que conteste.
let starting;
async function ensureApp() {
  try { return await api('GET', '/api/about'); } catch {}
  starting ||= (async () => {
    spawn(process.execPath, ['server.js'], { cwd: ROOT, detached: true, stdio: 'ignore' }).unref();
    for (let i = 0; i < 40; i++) {
      await new Promise(r => setTimeout(r, 250));
      try { return await api('GET', '/api/about'); } catch {}
    }
    throw new Error(`No consigo arrancar Mi Armario en ${BASE}. Ábrela con «Mi Armario.app» y vuelve a intentarlo.`);
  })().finally(() => { starting = null; });
  return starting;
}

const state = async () => { await ensureApp(); return api('GET', '/api/state'); };

// ── Formato de cara a la IA ────────────────────────────────────────────────────

function describe(item) {
  const wears = item.wears || [];
  return {
    id: item.id,
    nombre: item.name,
    categoria: CATEGORIES[item.category] || item.category,
    capa: item.category ? GROUP[item.category] || 'accessory' : 'sin categoría',
    colores: item.colors || undefined,
    estampado: item.pattern || undefined,
    material: item.material || undefined,
    marca: item.brand || undefined,
    temporadas: item.seasons?.length ? item.seasons : undefined,
    formalidad: `${item.formality || 2} de 5 (${FORMALITY[item.formality || 2]})`,
    etiquetas: tagsOf(item).map(tagLabel),
    veces_puesta: wears.length,
    ultima_vez: wears.at(-1),
    notas: item.notes || undefined,
    foto: !!item.image,
    por_completar: item.draft || undefined,
  };
}

function profileText(profile = {}) {
  const m = profile.measurements;
  return {
    estilo: profile.style || 'neutro',
    tipo_de_cuerpo: profile.bodyShape || 'sin calcular',
    medidas_cm: m ? { hombros: m.shoulders, pecho: m.bust, cintura: m.waist, cadera: m.hips } : 'sin medidas',
    // Reglas de la persona: respétalas siempre al proponer o planificar.
    dias_arreglado: (profile.dressUpDays || []).map(d => ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][d]),
    costumbres: profile.habits || undefined,
  };
}

// Foto reducida (lado mayor 640 px) para no gastar contexto de más; si no se puede, la original.
async function photo(item) {
  const buf = Buffer.from(await api('GET', '/images/' + encodeURIComponent(item.image)));
  const ext = path.extname(item.image).toLowerCase();
  if (process.platform === 'darwin') {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'armario-mcp-'));
    try {
      const src = path.join(dir, 'in' + ext), out = path.join(dir, 'out' + ext);
      await fs.writeFile(src, buf);
      await run('sips', ['-Z', '640', src, '--out', out]);
      return { data: (await fs.readFile(out)).toString('base64'), mime: ext === '.png' ? 'image/png' : 'image/jpeg' };
    } catch { /* sigue con la original */ } finally { await fs.rm(dir, { recursive: true, force: true }); }
  }
  return { data: buf.toString('base64'), mime: ext === '.png' ? 'image/png' : 'image/jpeg' };
}

const text = value => ({ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) });

// ── Herramientas ───────────────────────────────────────────────────────────────

const TOOLS = [
  {
    name: 'ver_armario',
    description: 'Lista las prendas del armario con sus datos (capa, colores, estampado, material, temporadas, formalidad, etiquetas, uso) y el perfil de la persona (estilo, tipo de cuerpo, medidas). Úsala primero para proponer conjuntos.',
    inputSchema: {
      type: 'object',
      properties: {
        capa: { type: 'string', enum: Object.keys(LAYERS), description: 'Solo prendas de esta capa.' },
        temporada: { type: 'string', enum: SEASONS, description: 'Solo prendas válidas para esta temporada (las que no indican temporada también entran).' },
        etiqueta: { type: 'string', description: 'Solo prendas con esta etiqueta (p. ej. trabajo, deporte, fiesta).' },
        por_completar: { type: 'boolean', description: 'Solo las prendas «por completar» (subidas en ráfaga, sin ficha).' },
      },
    },
    async run({ capa, temporada, etiqueta, por_completar } = {}) {
      const s = await state();
      const items = s.items.filter(i =>
        (!por_completar || i.draft)
        && (!capa || (GROUP[i.category] || 'accessory') === capa)
        && (!temporada || !i.seasons?.length || i.seasons.includes(temporada))
        && (!etiqueta || tagsOf(i).some(t => t === etiqueta || tagLabel(t).toLowerCase() === etiqueta.toLowerCase())));
      return [text({ perfil: profileText(s.profile), capas: LAYERS, total: items.length, prendas: items.map(describe) })];
    },
  },
  {
    name: 'ver_fotos',
    description: 'Devuelve las fotos de hasta 8 prendas para ver de verdad colores, tejidos y estilo antes de combinarlas.',
    inputSchema: {
      type: 'object',
      properties: { ids: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 8, description: 'Ids de prenda (de ver_armario).' } },
      required: ['ids'],
    },
    async run({ ids }) {
      const s = await state();
      const out = [];
      for (const id of ids.slice(0, 8)) {
        const item = s.items.find(i => i.id === id);
        if (!item) { out.push(text(`No existe la prenda ${id}.`)); continue; }
        out.push(text(`${item.name} (${id})`));
        if (!item.image) { out.push(text('Sin foto.')); continue; }
        const { data, mime } = await photo(item);
        out.push({ type: 'image', data, mimeType: mime });
      }
      return out;
    },
  },
  {
    name: 'completar_prenda',
    description: 'Rellena o corrige la ficha de una prenda (sobre todo las «por completar»). Mira antes su foto con ver_fotos y no inventes marca ni material si no se ven. Al completarla deja de estar «por completar».',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Id de la prenda.' },
        nombre: { type: 'string', description: 'Nombre corto y descriptivo, p. ej. «Botines chelsea marrones».' },
        categoria: { type: 'string', enum: Object.keys(CATEGORIES) },
        colores: { type: 'string', description: 'Uno o dos colores, p. ej. «azul marino» o «blanco y azul marino».' },
        estampado: { type: 'string', description: 'liso, rayas, cuadros, estampado gráfico…' },
        material: { type: 'string' },
        marca: { type: 'string' },
        temporadas: { type: 'array', items: { type: 'string', enum: SEASONS } },
        formalidad: { type: 'integer', minimum: 1, maximum: 5, description: '1 muy casual · 3 arreglado · 5 muy formal.' },
        etiquetas: { type: 'array', items: { type: 'string' }, description: 'Para qué es: deporte, casa, trabajo, playa, fiesta, viaje…' },
        notas: { type: 'string', description: 'Una o dos frases: cómo es y con qué combina.' },
      },
      required: ['id'],
    },
    async run({ id, nombre, categoria, colores, estampado, material, marca, temporadas, formalidad, etiquetas, notas }) {
      const s = await state();
      const item = s.items.find(i => i.id === id);
      if (!item) throw new Error(`No existe la prenda ${id}. Consulta ver_armario.`);
      const patch = Object.fromEntries(Object.entries({
        name: nombre, category: categoria, colors: colores, pattern: estampado, material, brand: marca,
        seasons: temporadas, formality: formalidad, tags: etiquetas, notes: notas,
      }).filter(([, v]) => v !== undefined));
      // Completa solo si ya tiene lo básico para entrar en los looks.
      const category = patch.category ?? item.category;
      if (category && (patch.seasons ?? item.seasons)?.length) patch.draft = false;
      const saved = await api('PUT', '/api/items/' + id, patch);
      return [text(`Ficha de «${saved.name}» guardada${saved.draft ? ' (sigue «por completar»: falta categoría o temporadas)' : ''}.`)];
    },
  },
  {
    name: 'ver_plan',
    description: 'Muestra el plan de looks por día (lo planificado y lo que se puso cada día) entre dos fechas. Úsala antes de planificar para no repetir.',
    inputSchema: {
      type: 'object',
      properties: {
        desde: { type: 'string', description: 'YYYY-MM-DD (por defecto, hace 7 días).' },
        hasta: { type: 'string', description: 'YYYY-MM-DD (por defecto, dentro de 14 días).' },
      },
    },
    async run({ desde, hasta } = {}) {
      const s = await state();
      const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv'); };
      const from = desde || day(-7), to = hasta || day(14);
      const name = id => s.items.find(i => i.id === id)?.name || '(prenda borrada)';
      const dates = new Set([...Object.keys(s.plan || {}), ...s.items.flatMap(i => i.wears || [])]);
      const out = [...dates].filter(d => d >= from && d <= to).sort().map(d => ({
        fecha: d,
        dia: new Date(d + 'T12:00').toLocaleDateString('es', { weekday: 'long' }),
        planificado: s.plan?.[d] ? { nombre: s.plan[d].name, prendas: s.plan[d].itemIds.map(name), motivo: s.plan[d].why } : undefined,
        puesto: s.items.filter(i => (i.wears || []).includes(d)).map(i => i.name),
      }));
      return [text({ hoy: day(0), desde: from, hasta: to, dias: out })];
    },
  },
  {
    name: 'planificar_dia',
    description: 'Guarda el conjunto de un día en el plan de la semana (se ve en Inicio). Sustituye lo que hubiera ese día.',
    inputSchema: {
      type: 'object',
      properties: {
        fecha: { type: 'string', description: 'YYYY-MM-DD' },
        prendas: { type: 'array', items: { type: 'string' }, minItems: 1, description: 'Ids de las prendas.' },
        nombre: { type: 'string', description: 'Nombre corto, p. ej. «Lunes de oficina».' },
        motivo: { type: 'string', description: 'Una frase: por qué ese conjunto ese día.' },
      },
      required: ['fecha', 'prendas'],
    },
    async run({ fecha, prendas, nombre, motivo }) {
      const s = await state();
      const missing = prendas.filter(id => !s.items.some(i => i.id === id));
      if (missing.length) throw new Error(`Estas prendas no existen: ${missing.join(', ')}. Consulta ver_armario.`);
      await api('PUT', '/api/plan/' + fecha, { itemIds: [...new Set(prendas)], name: nombre, why: motivo });
      return [text(`Planificado ${fecha}${nombre ? ` («${nombre}»)` : ''}.`)];
    },
  },
  {
    name: 'quitar_plan',
    description: 'Quita el conjunto planificado de un día.',
    inputSchema: { type: 'object', properties: { fecha: { type: 'string', description: 'YYYY-MM-DD' } }, required: ['fecha'] },
    async run({ fecha }) {
      await ensureApp();
      await api('DELETE', '/api/plan/' + fecha);
      return [text(`Quitado el plan del ${fecha}.`)];
    },
  },
  {
    name: 'ver_looks',
    description: 'Lista los looks guardados, con sus prendas, para no repetir y aprender qué le gusta a la persona.',
    inputSchema: { type: 'object', properties: {} },
    async run() {
      const s = await state();
      const name = id => s.items.find(i => i.id === id)?.name || '(prenda borrada)';
      return [text(s.looks.map(l => ({ id: l.id, nombre: l.name, prendas: l.itemIds.map(name), motivo: l.why || undefined, creado: l.createdAt?.slice(0, 10) })))];
    },
  },
  {
    name: 'guardar_look',
    description: 'Guarda un conjunto en «Looks» de la app. Úsala solo cuando la persona quiera guardar el conjunto propuesto.',
    inputSchema: {
      type: 'object',
      properties: {
        nombre: { type: 'string', description: 'Nombre corto del look, p. ej. «Cena de viernes».' },
        prendas: { type: 'array', items: { type: 'string' }, minItems: 1, description: 'Ids de las prendas.' },
        motivo: { type: 'string', description: 'Una o dos frases: por qué funciona el conjunto.' },
      },
      required: ['nombre', 'prendas'],
    },
    async run({ nombre, prendas, motivo = '' }) {
      const s = await state();
      const missing = prendas.filter(id => !s.items.some(i => i.id === id));
      if (missing.length) throw new Error(`Estas prendas no existen: ${missing.join(', ')}. Consulta ver_armario.`);
      const look = await api('POST', '/api/looks', { name: nombre, itemIds: [...new Set(prendas)], why: motivo });
      return [text(`Guardado «${look.name}». Lo verás en Looks → Guardados (${BASE.replace('127.0.0.1', 'localhost')}/#/looks); recarga la página si ya estaba abierta.`)];
    },
  },
];

const INSTRUCTIONS = `Mi Armario es una app local con la ropa de la persona. Para crear conjuntos:
1. Llama a ver_armario (filtra por temporada o etiqueta si la ocasión lo pide) y, si dudas de colores o estilo, a ver_fotos.
2. Usa solo prendas que existan. Un conjunto lleva base + abajo (o una pieza única) y calzado si lo hay; la capa intermedia va encima de una base; en verano, sin jersey ni abrigo.
3. Respeta siempre las costumbres y los días de ir arreglado del perfil (esos días, camisa o algo más formal). Ten en cuenta el tipo de cuerpo, la formalidad de la ocasión y no mezcles más de una prenda protagonista (estampada o de color fuerte).
4. Explica en pocas palabras por qué funciona y guarda con guardar_look solo si la persona lo pide.
5. Para planificar la semana: mira ver_plan (no repitas la parte de arriba en días seguidos ni lo de la semana anterior), usa el calzado y guarda cada día con planificar_dia.
6. Si te piden completar prendas, usa ver_armario con por_completar, mira sus fotos y rellena cada ficha con completar_prenda.
Responde en español.`;

// ── Protocolo MCP (JSON-RPC 2.0 por stdio) ─────────────────────────────────────

const send = msg => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...msg }) + '\n');

async function handle({ id, method, params }) {
  switch (method) {
    case 'initialize':
      return {
        protocolVersion: params?.protocolVersion || '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'mi-armario', version },
        instructions: INSTRUCTIONS,
      };
    case 'ping': return {};
    case 'tools/list':
      return { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) };
    case 'tools/call': {
      const tool = TOOLS.find(t => t.name === params?.name);
      if (!tool) throw Object.assign(new Error(`Herramienta desconocida: ${params?.name}`), { code: -32602 });
      try {
        return { content: await tool.run(params.arguments || {}) };
      } catch (e) {
        return { content: [text(e.message)], isError: true };
      }
    }
    default:
      throw Object.assign(new Error(`Método no soportado: ${method}`), { code: -32601 });
  }
}

createInterface({ input: process.stdin }).on('line', async line => {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return send({ id: null, error: { code: -32700, message: 'JSON no válido' } }); }
  if (msg.id === undefined) return; // notificaciones (initialized, cancelled…): no llevan respuesta
  try {
    send({ id: msg.id, result: await handle(msg) });
  } catch (e) {
    send({ id: msg.id, error: { code: e.code || -32603, message: e.message } });
  }
});
