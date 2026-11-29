# Mi Armario

**A 100 % local wardrobe manager.** Photograph your clothes, build outfits, see what you're missing, tidy up your closet. Your photos and body measurements never leave your computer: no account, no cloud, no paid AI.

*[Leer en español](README.es.md)*

## Features

- **Home** — your week of looks (move between weeks and ask the stylist to plan a whole week): the outfit for each day (suggested by the generator, chosen by you, or what you wore), reminders and an illustrated card for every section.
- **Two looks** — «Ambiente» (dark, with a background tinted by the colors of your clothes and a bottom dock) or «Clásico». Choose in Settings.
- **Stylist** — chat with Claude about your clothes (see below).
- **Wardrobe** — your garments with photos: automatic cutout with Apple Vision on macOS (like «Copy subject»), plain-background removal, cleanup of stray pixels, iPhone HEIC photos (macOS), and a detailed card for each item. Up to two colors and tags (sport, home, work…) per item; filter by color or tag and sort by color, type or how often you wear things.
- **Burst photos** — shoot garments one after another from your phone; each one is cut out and saved as «Por completar», and the stylist fills in the cards from the photos.
- **"I wore this today"** — mark a garment or a whole look as worn to know what you really use.
- **Looks** — outfit combinations generated with simple local rules (neutral base, one statement piece) for everyday or for any of your tags (e.g. sport), without mixing sportswear into everyday looks, and saved looks.
- **Try-on** — an *inventory* view where every type of piece has its own slot (head, torso, hands, rings, feet…), a flat-lay view, and an experimental mannequin built from your measurements.
- **Packing** — plan a trip by days, season and tags: what to take from your wardrobe plus underwear and basics, as a checklist you tick off while packing.
- **What's missing** — the basics most wardrobes have, and how balanced yours is.
- **Tidy up** — review your wardrobe by category and decide what to keep, inspired by Marie Kondo's method; see what you haven't worn in six months, how to arrange your closet from dark to light, and folding guides for every type of garment.
- **My body** — your measurements, body shape and cut advice.
- **Backup** — your whole wardrobe in a single file, to restore on this or another computer.
- **Use it from your phone** — turn on local-network access in Settings and open it on your phone over your own wifi; add it to the home screen like an app.

## Getting started

You only need [Node.js](https://nodejs.org) 20 or later. No dependencies to install.

```bash
npm start
```

Then open http://localhost:4321. On macOS you can also double-click `Abrir Armario.command`.

Your data lives in `data/` (cards in `db.json`, photos in `images/`) and is excluded from git.

## Outfits with AI (MCP)

Optional. `mcp/server.js` is a dependency-free [MCP](https://modelcontextprotocol.io) server that lets a compatible assistant (Claude Desktop, Claude Code…) read your clothes, their photos, your profile and your looks, and save the outfits it suggests. It uses the AI from your own subscription: the app never calls any API. If the app isn't running, the server starts it in the background.

Tools: `ver_armario`, `ver_fotos`, `ver_looks`, `guardar_look`, `completar_prenda`, `ver_plan`, `planificar_dia` and `quitar_plan`.

- **Claude Code:** open this folder and approve the `mi-armario` server from `.mcp.json`.
- **Claude Desktop:** add this to `~/Library/Application Support/Claude/claude_desktop_config.json`, with the full path to Node (`which node`) and to this folder:

```json
{ "mcpServers": { "mi-armario": { "command": "/path/to/node", "args": ["/path/to/Mi Armario/mcp/server.js"] } } }
```

Note that whatever data and photos the assistant reads are sent to its AI.

**Inside the app:** the «Estilista» module is a chat that runs Claude Code with your subscription (the copy bundled with Claude Desktop, or a standalone install). Claude Code runs with no built-in tools: it only sees your wardrobe through this MCP server. The first time it asks you to sign in with your Claude account; requests count towards your plan's usage.

## How it's built

No frameworks, no build step: plain Node on the server and native ES modules in the browser.

```
server.js            entry point
core/server/         database (data/db.json), HTTP, photos, events, module loader
core/client/         index.html, app bootstrap, API, utilities, garment catalog
ui/                  design system: tokens, base and components (atoms, molecules, organisms)
modules/<id>/        one folder per feature
tools/               helper scripts (e.g. the mannequin silhouettes generator)
docs/                module template and documentation
data/                your data (never committed)
```

### Modules

Every folder in `modules/` is independent and can be turned on or off in **Settings → Modules**.

| Module     | What it does                                          | Needs           |
|------------|-------------------------------------------------------|-----------------|
| `wardrobe` | Garments with photos, background removal, item card   | —               |
| `looks`    | Generated combinations and saved looks                | wardrobe        |
| `tryon`    | Inventory, flat lay and mannequin views, fitting points | wardrobe, body |
| `trip`     | Packing lists with checkboxes                         | wardrobe        |
| `gaps`     | Missing basics and wardrobe balance                   | wardrobe        |
| `tidy`     | Review by category and folding guides                 | wardrobe        |
| `body`     | Measurements, body shape and mannequin silhouette     | —               |
| `settings` | Preferences, modules, backup and data                 | —               |

A module contains:

- `module.json` — name, description, version, order, icon, dependencies (`requires`), whether it's always on (`core`) and its server part (`server`).
- `client.js` — exports `{ setup(app), mount(view, app), show(app) }`, all optional.
  - `setup` offers services (`app.provide('name', {...})`), uses others' (`app.use('name')`) and listens to events (`app.on`).
  - `mount` builds its tab inside `view.body`, with buttons in `view.actions`.
  - `show` runs every time its tab opens.
- `style.css` — its styles, using the tokens in `ui/tokens.css`.
- `server.js` (optional) — `export function register({ router, db, save, events, ... })` to add `/api/...` routes.

Modules never call each other directly: they talk through **services** (`wardrobe`, `looks`, `tryon`, `body`) and **events** (`items:changed`, `item:deleted`, `looks:changed`, `profile:changed`, `body:changed`). If an optional module is off, the rest keep working.

Want to build one? Copy [`docs/module-template`](docs/module-template) into `modules/` and read [CONTRIBUTING.md](CONTRIBUTING.md).

## Status

Version 0.2.0 — early but usable (see [CHANGELOG.md](CHANGELOG.md)). The interface is in Spanish for now; translations are one of the first things we'd love help with. The mannequin try-on is experimental: flat photos never look like clothes being worn.

## License

[AGPL-3.0-or-later](LICENSE). You can use, study, change and share it. If you distribute a modified version, or offer it as a web service, you must publish your source code under the same license.
