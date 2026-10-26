# Contributing to Mi Armario

Thanks for wanting to help! *(Puedes escribir en español o en inglés.)*

## Principles

1. **Local first.** Nothing leaves the user's computer by default: no tracking, no cloud, no remote APIs. A feature that needs the internet must be optional and say so clearly.
2. **No dependencies, no build step.** Plain Node on the server, native ES modules in the browser. Anyone should be able to run `npm start` and read the code.
3. **One feature, one module.** New functionality goes in its own folder under `modules/`. Modules talk through services and events, never by importing each other's internals.
4. **Use the design system.** Build interfaces with the classes in `ui/components.css` and the tokens in `ui/tokens.css`. If you need a new shared component, add it to `ui/` rather than styling it inside your module.

## Getting started

```bash
npm start
```

Open http://localhost:4321. Your test data lives in `data/`, which git ignores.

## Creating a module

1. Copy `docs/module-template/` to `modules/<your-id>/`.
2. Edit `module.json` (name, description, icon, `requires`).
3. Build your tab in `client.js` and its styles in `style.css`.
4. Need to store data or add API routes? Add a `server.js` (see the template) and declare it in `module.json`.
5. Reload the app: modules are discovered automatically and can be toggled in **Settings → Modules**.

Useful pieces:

- `app.state` — items, looks, profile and settings, as stored by the server.
- `app.provide(name, service)` / `app.use(name)` — offer or use services (`wardrobe`, `looks`, `tryon`, `body`).
- `app.on(event, fn)` / `app.emit(event, data)` — events such as `items:changed` or `profile:changed`.
- `app.addSettings({ title, render(el, app) })` — add a section to Settings.
- `app.use('wardrobe').addFormTool({ mount(container, form) })` — add a tool to the garment card.
- `ui/components.js` — `icon`, `thumb`, `itemTile`, `emptyState`, `flatLay`, `inventory`, `itemDetails`…

## Good first contributions

- **Translations:** the interface is in Spanish. Moving the texts to `locales/` files and adding English is the most wanted task.
- **New slots and categories:** e.g. swimwear, underwear, socks.
- **Folding guides:** more garment types in `modules/tidy/folding.js`.
- **Accessibility:** keyboard navigation and screen reader checks.

## Pull requests

- Keep them small and focused on one thing.
- Describe what changes for the user, and add a screenshot if it touches the interface.
- Never commit anything from `data/`: no real photos of anyone without their consent.
- By contributing you agree that your work is published under the project license (AGPL-3.0-or-later).
