# Changelog

## 0.2.0 — 2026-11-29

- **Home** («Inicio»): your week of looks. Each day shows what you wore, the outfit you chose, or a suggestion from the looks generator. Move between weeks with the arrows and plan a whole week with the stylist. Plans are saved in `db.plan`.
- **«Ambiente» theme**: a dark look with a background tinted by the colors of your clothes and a bottom dock. Clothes are always shown on light paper. The classic look is still available in Settings.
- **Stylist** («Estilista»): an in-app chat with Claude that uses your own Claude subscription through Claude Code (no paid API). It only sees your wardrobe through the MCP server. Outfit proposals appear as cards you can save or try on.
- **MCP server** (`mcp/server.js`): `ver_armario`, `ver_fotos`, `ver_looks`, `guardar_look`, `completar_prenda`, `ver_plan`, `planificar_dia` and `quitar_plan`.
- **Burst photos**: take photos one after another from your phone. Each one is cut out on the Mac and saved as «Por completar», and the stylist fills in the cards from the photos.
- **Lock a garment in Looks**: the generator builds outfits around the pieces you lock.
- **Dress-up days and habits**: on the days you choose (for example, Fridays), suggestions use a shirt or something smarter. Write your habits in free text and the stylist respects them.
- The generator now leaves out garments you decided to let go of in «Orden».
- A beta package for Mac testers (`node tools/build-beta.mjs`) and a Mac launcher.

## 0.1.0 — 2026-10-24

First version: wardrobe with photos and cutout, looks, try-on, what's missing, tidy up, my body, packing, backup and phone access over the local network.
