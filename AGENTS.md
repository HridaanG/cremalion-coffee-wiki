## Permanent Anti-Slop & Verification Guardrails (Non-Negotiable)

1. **No Generation From Memory:** Never author new wiki entries, chemical constants, botanical genetics, or bibliographic citations from model memory. Only extract structured facts from primary source text explicitly provided by the user or retrieved verbatim from verified primary institutions (World Coffee Research, SCA, NCBI PubMed/PubChem, peer-reviewed journals).
2. **No Bulk Expansion:** Never add more than `5` new wiki entries in a single run, and default all newly inserted records in `src/data/wiki.db` to `verified = 0` (`reviewed_by = 'pending'`) until their `primary_source_title`, `primary_source_url`, and verbatim `source_excerpt` pass `node scripts/verify-sources.mjs`.
3. **Game-First Priority:** Keep `/play` (Cremalion) fast, bug-free, and central to the experience; a lean, `100%` source-verified archive beats a large unverified encyclopedia.
4. **Commit & Push After Verification:** After `npm run build` (which chains `node scripts/verify-sources.mjs && astro build && node scripts/audit-dist.mjs`) exits with code `0`, commit changes and push immediately using `git -4 -c http.version=HTTP/1.1 push -v origin main` (forcing IPv4 and HTTP/1.1 so Windows never stalls).

## Design & Editorial Guardrails

Always follow [DESIGN.md](./DESIGN.md) before modifying styles, layouts, or prose in `src/content/prose/`.
Key invariants: archival `#f2ead8` newsprint + `#1e130c` roast ink palette, `1px` hairline rules, `2px` crisp corners, `Newsreader`/`JetBrains Mono`/`Plus Jakarta Sans`/`Pixelify Sans` font hierarchy, zero glass blur/neon/gradients/star icons, and strict spoiler isolation (never leak `roast_tier` or `roast_points` inside wiki articles).

## Mandatory Academic Prose Rules (`src/content/prose/`)

1. **Zero Em Dashes:** Never use em dashes (`—`) or double hyphens (`--`) anywhere in article prose. Use commas, parentheses, semicolons, or separate declarative sentences instead.
2. **Banned AI Vocabulary & Rhetorical Clichés:** Never use words or constructions including *"delve"*, *"testament"*, *"symphony"*, *"tapestry"*, *"elevate"*, *"renowned"*, *"exquisite"*, *"unlock"*, *"landscape"*, *"beacon"*, *"celebrated"*, *"legendary"*, *"prized"*, *"vibrant"*, *"extraordinary"*, *"remarkable"*, *"not just X, it is Y"*, *"whether you are a... or a..."*, or decorative three-adjective lists.
3. **Academic Register:** Write in dry, precise, third-person declarative prose modeled on Wikipedia Featured Articles, World Coffee Research (WCR) monographs, and the *Journal of Agricultural and Food Chemistry*. Lead with empirical measurements (altitude in MASL, concentrations in ppm or mg/L, roast temperatures in °C, extraction yield percentages, genetic parentage) and avoid conversational filler or marketing superlatives.
4. **Wikipedia-Style Citations & Margin Note:** Attach verifiable inline Markdown footnotes (`[^1]`, `[^2]`) backed by numbered bibliographic definitions matching every inline reference (zero orphan references, zero unused definitions) alongside one `> **Roaster's Margin Note:** ...` blockquote. Link only to other `verified = 1` entries using internal `[Title](/category/slug/)` Markdown links.

## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)
