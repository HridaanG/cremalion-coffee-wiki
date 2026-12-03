## Design & Editorial Guardrails

Always follow [DESIGN.md](./DESIGN.md) before modifying styles, layouts, or prose in `src/content/prose/`.
Key invariants: archival `#f2ead8` newsprint + `#1e130c` roast ink palette, `1px` hairline rules, `2px` crisp corners, `Newsreader`/`JetBrains Mono`/`Plus Jakarta Sans`/`Pixelify Sans` font hierarchy, zero glass blur/neon/gradients/star icons, zero LLM filler copy, empirical measurements, one `Roaster's Margin Note`, and `Primary Sources & Further Reading` on every prose article.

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
