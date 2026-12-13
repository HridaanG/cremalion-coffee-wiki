# DESIGN.md — Cremalion & Specialty Coffee Compendium

Permanent aesthetic, structural, and editorial guardrails for every component, stylesheet, and compendium article in `cremalion-coffee-wiki`.

## 1. Aesthetic Direction
**"1990s Botanical & Roastery Field Logbook + 16-Bit Handheld Cart"**
Inspired by physical sample cupping sheets, *Papers, Please* tactile stamped ledger documents, and *Coffee Talk* warm indie pixel-art atmosphere.

Every page should look and feel like an inked botanical & roastery archive printed on textured newsprint—paired with hand-crafted 16-bit pixel dioramas (`public/art/`) and tactile brass-and-walnut arcade hardware on `/play`.

## 2. Color & Surface System
| Token | Hex / Value | Role |
| :--- | :--- | :--- |
| `--cr-canvas` | `#f2ead8` | Warm archival newsprint background (paired with subtle SVG noise grain) |
| `--cr-surface` | `#fbf6ea` | Clean specimen ledger card surface |
| `--cr-parchment` | `#e5dac2` | Aged kraft strip / table header tint |
| `--cr-ink` | `#1e130c` | Primary deep roast typography & inked borders |
| `--cr-ink-muted` | `#563e30` | Secondary sepia captions & labels |
| `--cr-rule` | `rgba(30, 19, 12, 0.22)` | Hairline `1px` ledger divider rules |
| `--cr-accent` | `#c2551a` | Terracotta stamp ink (primary actions, active markings) |
| `--cr-teal` | `#1f7a6e` | Verification teal ink |
| `--cr-brass` | `#b88628` | Roasted console trim & spectrometer dial accents |
| Console Walnut (`/play`) | `#18100c` / `#221611` | Solid opaque oiled walnut hardware surface (no glass blur) |

### Geometry Rules
- **Hairline rules (`1px solid rgba(30, 19, 12, 0.22)`)** over heavy toy boxes or thick drop shadows.
- **Crisp `2px` corners (`border-radius: 2px`)** across encyclopedia logbook surfaces, inputs, tables, and `/play` hardware panels (no bubbly pill cards or SaaS modals).

## 3. Typography Hierarchy
- **Editorial Serif (`Newsreader`, fallback `Fraunces`, Georgia):** Article `<h1>` titles, encyclopedia broadsheet mastheads, pull-quotes, and Roaster's Margin Note callouts.
- **Technical Monospace (`JetBrains Mono`):** Specimen stamp tables, catalog index codes (`[VAR-01]`, `[BRW-04]`), Agtron spectrometer numbers, water chemistry ppm metrics, and score odometers.
- **Body Sans (`Plus Jakarta Sans`):** Clean UI controls and sustained technical prose reading (`16px` / `1.7` line-height).
- **16-Bit Pixel Display (`Pixelify Sans`):** Strictly reserved for the `CREMALION` game wordmark and roast-tier rubber stamps (`GREEN BEAN`, `COAL`, `FRENCH`, `MEDIUM-DARK`, `CITY`, `NORDIC`, `ULTRALIGHT`). Never use it for paragraphs or micro-labels.

## 4. Explicitly Banned Visual Patterns ("Zero AI Slop")
- **ZERO** frosted-glass cards (`backdrop-filter: blur`), translucent SaaS overlays, or glossy highlights.
- **ZERO** linear/radial gradient buttons or neon box-shadow halos (`box-shadow: 0 0 ...`).
- **ZERO** sparkle/star decorative icons (`★`, `✨`, `⚡`, `🔥`). Use catalog stamp prefixes (`SPECIMEN //`, `FILE`, `[INDEX]`) instead.
- **ZERO** centered generic hero banners or uniform symmetric 2-col/3-col marketing card grids. Use the asymmetric `65% / 35%` broadsheet ledger on `/`.
- **ZERO** floating boxes obstructing the center of `/play/`'s roastery artwork—80%+ of `/play` stays open to the pixel scene, with a low-profile **Roaster's Cupping Console** docked along the lower third.

## 5. Editorial & Content Rules (`src/content/prose/`)
- **Tone:** Dry, empirical third-person prose modeled on Wikipedia Featured Articles, World Coffee Research monographs, and the *Journal of Agricultural and Food Chemistry*. Zero conversational filler or promotional adjectives.
- **Zero Em Dashes:** Never use em dashes (`—`) or double hyphens (`--`) anywhere in article prose. Use commas, parentheses, semicolons, or separate sentences instead.
- **Banned LLM Filler Words & Clichés:** Never use *renowned*, *exquisite*, *testament*, *elevate*, *elevating*, *delve*, *unlock*, *landscape*, *beacon*, *in the world of*, *celebrated*, *legendary*, *prized*, *vibrant*, *unmatched*, *unrivaled*, *culinary masterpiece*, *symphony*, *tapestry*, *undisputed*, *"not just X, it is Y"*, *"whether you are a... or a..."*, or decorative three-adjective lists.
- **Structural Variety:** Tailor section `##` headings to the subject matter of each entry rather than repeating generic headings across articles.
- **Empirical Precision:** Cite concrete physical values (°C, microns, ppm GH/KH or mg/L, extraction yield %, TDS %, `aw`, masl altitude, chromosome count, fermentation pH, DTR %).
- **Required Modules per Entry:**
  1. One empirical `> **Roaster's Margin Note:** ...` callout block.
  2. `3` to `6` inline Markdown footnotes (`[^1]`, `[^2]`) backed by bibliographic definitions rendering into `<ol class="wiki-references">` (World Coffee Research, SCA *Sensory Lexicon* & *Flavor Wheel*, Flament *Coffee Flavor Chemistry*, Hendon & Colonna-Dashwood *Water for Coffee*, Rao *The Coffee Roaster's Companion*, Gagné *The Physics of Filter Coffee*, Cenicafé, CCRI India).
  3. 3 to 6 contextual internal Markdown links `[Title](/category/slug/)` tying varietals, volatile chemistry, processing methods, origins, equipment, and cupping notes into a bidirectional graph.
- **Spoiler Isolation:** `roast_tier`, `roast_points`, and `game_prompts` stay strictly inside `src/data/wiki.db` and `src/data/cremalion-pool.json`. Never print Cremalion tiers or point values in wiki articles.
