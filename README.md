# Cremalion — 16-Bit Specialty Coffee Compendium & Game

**Cremalion** is a cozy 16-bit pixel-art specialty coffee wiki and playable roast-tier word game built with **Astro**, **Starlight**, and **React**.

## Highlights

- **Zero External Media:** 100% CSS + inline `<svg shape-rendering="crispEdges">` 16x16 pixel sprites (`PixelSprite`, `PixelBean`) and a Web Audio API 8-bit synthesizer (`src/lib/soundEngine.ts`).
- **Bidirectional Wiki Graph:** Build-time indexer (`src/lib/wikiGenerator.mjs`) scans `src/content/docs/` to generate:
  - `src/data/backlinks.json` for automatic **Referenced By (Backlinks)** + **Suggest an Edit** YAML modal on every wiki entry.
  - `src/data/cremalion-pool.json` powering *Cremalion* directly from entry frontmatter.
- **Playable `/play/` Arcade Route:** 5-prompt specialty coffee challenge across 6 roast tiers (`Coal 10` → `French / Vienna 15` traps → `Full City 30` → `City 60` → `Nordic 85` → `Ultralight 100`), Casual vs. Hardcore Blind modes, fuzzy & alias matching, Agtron thermometer, and shareable run grid.

## Commands

| Command | Action |
| :--- | :--- |
| `npm install` | Install dependencies |
| `npm run dev` | Start dev server at `localhost:4321` |
| `npm run build` | Type-sync, build static site, and index Pagefind search into `./dist/` |
| `npm run preview` | Preview `./dist/` locally |
| `npx astro check` | Run Astro & TypeScript diagnostics |
