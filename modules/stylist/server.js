// Estilista: chat con Claude dentro de la app, usando Claude Code y la suscripción de la persona.
// Claude Code se lanza sin herramientas propias: solo ve el armario a través del MCP de mcp/server.js.
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TOOLS = ['ver_armario', 'ver_fotos', 'ver_looks', 'guardar_look', 'completar_prenda', 'ver_plan', 'planificar_dia', 'quitar_plan'].map(t => `mcp__mi-armario__${t}`);

const PROMPT = `Eres el estilista personal de la app Mi Armario. Hablas en español, con frases cortas y un tono cercano.
Solo puedes ver la ropa de la persona con las herramientas de Mi Armario: úsalas antes de proponer nada y no inventes prendas.
El perfil (en ver_armario) trae sus días de ir arreglado y sus costumbres: respétalos siempre; esos días va con camisa o algo más formal, aunque eso obligue a repetir la camisa.
Para combinar: base + abajo (o una pieza única), capa intermedia encima de una base, exterior y calzado si los hay; respeta temporada y ocasión, tipo de cuerpo y como mucho una prenda protagonista (estampada o de color fuerte). Si dudas de un color o un tejido, mira las fotos.
Cada vez que propongas un conjunto, termina esa propuesta con una línea exactamente así (con los ids de ver_armario):
LOOK: Nombre corto | id1, id2, id3
La app convierte esa línea en una tarjeta con las fotos y un botón para guardarlo, así que no llames a guardar_look salvo que la persona te pida guardarlo tú.
Si te piden planificar días o la semana, mira primero ver_plan, varía las prendas (sin repetir la parte de arriba en días seguidos), incluye calzado y guarda cada día con planificar_dia; al acabar, resume la semana día a día en una lista corta y no hace falta añadir líneas LOOK.
Si te piden completar prendas «por completar», mira sus fotos (de 8 en 8) y rellena cada ficha con completar_prenda: categoría, colores, estampado, temporadas, formalidad y unas notas; marca o material solo si se ven. Al acabar, resume en una lista qué has rellenado.
Si te preguntan qué comprar, di qué falta y por qué, sin marcas ni tiendas concretas salvo que las pidan.`;

// Claude Code instalado aparte, o el que trae Claude Desktop (la carpeta cambia con cada versión).
async function findClaude() {
  if (process.env.ARMARIO_CLAUDE) return process.env.ARMARIO_CLAUDE;
  const home = os.homedir();
  const candidates = [path.join(home, '.local/bin/claude'), path.join(home, '.claude/local/claude'), '/opt/homebrew/bin/claude', '/usr/local/bin/claude'];
  try { candidates.unshift((await run(process.platform === 'win32' ? 'where' : 'which', ['claude'])).stdout.split('\n')[0].trim()); } catch {}
  const found = candidates.find(p => p && existsSync(p));
  if (found) return found;
  if (process.platform !== 'darwin') return null;
  const base = path.join(home, 'Library/Application Support/Claude/claude-code');
  const versions = (await fs.readdir(base).catch(() => [])).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).reverse();
  for (const v of versions) {
    for (const build of await fs.readdir(path.join(base, v)).catch(() => [])) {
      const bin = path.join(base, v, build, 'claude.app/Contents/MacOS/claude');
      if (existsSync(bin)) return bin;
    }
  }
  return null;
}

// Sin las variables de una sesión de Claude que pudiera haber arrancado la app, ni claves de API
// (con ANTHROPIC_API_KEY se cobraría aparte): siempre la sesión de la suscripción.
const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|ANTHROPIC)/.test(k)));

export function register({ router, readJson, DATA, HttpError }) {
  const CWD = path.join(DATA, '.stylist'); // carpeta vacía: Claude Code no lee nada del proyecto
  const mcpConfig = JSON.stringify({
    mcpServers: { 'mi-armario': { command: process.execPath, args: [path.join(ROOT, 'mcp/server.js')], env: { PORT: String(process.env.PORT || 4321) } } },
  });

  router.get('/api/stylist/status', async () => {
    const bin = await findClaude();
    if (!bin) return { found: false, loggedIn: false };
    try {
      const { stdout } = await run(bin, ['auth', 'status'], { env: cleanEnv(), timeout: 15000 });
      return { found: true, loggedIn: !!JSON.parse(stdout).loggedIn };
    } catch (e) {
      // Sin sesión, «auth status» sale con error pero imprime el JSON igualmente.
      try { return { found: true, loggedIn: !!JSON.parse(e.stdout).loggedIn }; } catch { return { found: true, loggedIn: false }; }
    }
  });

  // Abre una ventana de Terminal con el inicio de sesión: la persona confirma en el navegador con su cuenta.
  router.post('/api/stylist/login', async () => {
    const bin = await findClaude();
    if (!bin) throw new HttpError(404, 'No encuentro Claude Code.');
    if (process.platform !== 'darwin') throw new HttpError(501, `Ejecuta en una terminal: "${bin}" auth login`);
    const script = path.join(os.tmpdir(), 'mi-armario-login.command');
    await fs.writeFile(script, `#!/bin/zsh\necho "Inicia sesión con tu cuenta de Claude en el navegador que se abre."\n"${bin}" auth login --claudeai\necho\necho "Listo. Vuelve a Mi Armario; puedes cerrar esta ventana."\n`, { mode: 0o755 });
    await run('open', [script]);
  });

  // Respuesta en streaming, una línea JSON por evento: text, tool, done o error.
  router.post('/api/stylist/chat', async ({ req, res }) => {
    const { message, sessionId } = await readJson(req);
    if (!message?.trim()) throw new HttpError(400, 'Mensaje vacío');
    const bin = await findClaude();
    if (!bin) throw new HttpError(404, 'No encuentro Claude Code.');
    await fs.mkdir(CWD, { recursive: true });

    const args = [
      '-p', message, '--output-format', 'stream-json', '--verbose', '--include-partial-messages',
      '--tools', '', '--mcp-config', mcpConfig, '--strict-mcp-config', '--allowedTools', ...TOOLS,
      '--system-prompt', PROMPT,
    ];
    if (sessionId) args.push('--resume', sessionId);

    res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' });
    const emit = obj => res.write(JSON.stringify(obj) + '\n');
    const child = spawn(bin, args, { cwd: CWD, env: cleanEnv(), stdio: ['ignore', 'pipe', 'pipe'] });
    req.on('close', () => { if (!res.writableEnded) child.kill(); });

    let buf = '', stderr = '', newTurn = false, finished = false;
    child.stderr.on('data', d => { stderr += d; });
    child.stdout.on('data', d => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line) continue;
        let m;
        try { m = JSON.parse(line); } catch { continue; }
        if (m.type === 'stream_event') {
          const ev = m.event;
          if (ev.type === 'message_start') newTurn = true;
          if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') {
            emit({ type: 'text', text: ev.delta.text, newTurn });
            newTurn = false;
          }
        } else if (m.type === 'assistant') {
          for (const c of m.message?.content || []) if (c.type === 'tool_use') emit({ type: 'tool', name: c.name.replace('mcp__mi-armario__', '') });
        } else if (m.type === 'result') {
          finished = true;
          if (m.is_error) emit({ type: 'error', message: m.result || 'Claude no ha podido responder.' });
          emit({ type: 'done', sessionId: m.session_id });
        }
      }
    });
    await new Promise(resolve => child.on('close', code => {
      if (code && !finished && !res.writableEnded) emit({ type: 'error', message: stderr.trim().split('\n').pop() || `Claude Code terminó con código ${code}` });
      res.end();
      resolve();
    }));
  });
}

