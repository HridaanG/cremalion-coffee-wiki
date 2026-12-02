---
title: "Extraction Yield"
description: "Percentage of dry ground coffee mass dissolved into the cup, governing the balance between sour under-extraction and bitter astringency."
category: "science"
roast_tier: "Full City"
roast_points: 30
aliases: ["Extraction Yield", "EY", "Extraction %", "Extraction Percentage", "Brew Yield"]
prompts: ["brewing-science"]
specs:
  Formula: "EY (%) = (Beverage Weight × TDS%) / Dry Dose Weight"
  Ideal Filter Range: "19.0%–22.5% (SCA Gold Cup: 18–22%)"
  Ideal Espresso Range: "18.5%–24.0% (Turbo & Soup shots push higher)"
  Maximum Theoretical: "~28–30% (total water-soluble coffee mass)"
  Measurement Tool: "Optical refractometer + 0.1g scale"
  Governing Factors: "Grind size, contact time, temperature, agitation, water chemistry"
---

**Extraction Yield (EY)** measures what percentage of your dry ground coffee actually dissolved into the final beverage. Roasted coffee is roughly `28–30%` water-soluble by mass; the remaining `70%+` is insoluble cellulose fiber. Because different flavor families dissolve at predictable rates during brewing, Extraction Yield acts as the master compass for dialing in sweetness, clarity, and structure—independent of how strong or diluted the cup feels (which is measured by [Total Dissolved Solids](/science/total-dissolved-solids/)).

## Sequential Extraction Mechanics

Hot water extracts soluble coffee compounds in three overlapping waves:

1. **Early Phase (`<18%` EY):** Simple organic acids (citric, malic, phosphoric), fruit esters, and volatile aromatics dissolve almost instantaneously, alongside salty mineral ions. Stopping here leaves a cup sharp, sour, hollow, and lacking sweetness.
2. **Sweet Spot (`19–22.5%` EY):** Disaccharides, caramelized Maillard sugars, and balanced chocolate/floral aromatics catch up to buffer the early acidity, creating syrupy sweetness and a clean finish.
3. **Late Phase (`>23–25%` EY):** Large, sluggish phenolic compounds, chlorogenic acid lactones, and dry woody tannins dissolve last. Pushing into this zone produces drying astringency—unless extraction is remarkably even, as in a [Tricolate](/brewing/tricolate/) or [Soup Shot](/brewing/soup-shot/).

## Practical Dial-In & Calculation

Suppose you brew `15g` of [Typica](/varietals/typica/) into `245g` of liquid beverage, and a refractometer reads `1.32%` TDS:

`EY = (245g × 1.32) / 15g = 21.56%`

- **If Sour & Thin (`<18.5%` EY):** Grind finer, raise brew water temperature (`94–96 °C`), add gentle bloom agitation, or extend steep time in immersion brewers like the [Hario Switch](/brewing/hario-switch/).
- **If Dry, Bitter & Hollow (`>23%` EY or Channeled):** Coarsen grind slightly, reduce pouring turbulence, or lower water temperature (`88–91 °C`) for darker roasts.

## Common Pitfalls & Troubleshooting

- **High EY Caused by Channeling Paradox:** A high overall EY reading (`22%`) can still taste both sour *and* astringent if water carved a fast channel—over-extracting `25%` along one path while leaving surrounding grounds at `16%`. Fix puck/bed evenness before chasing higher numbers.
- **Confusing Strength with Extraction:** Adding more coffee (`1:13` instead of `1:16`) makes the cup stronger (higher TDS) while actually *lowering* Extraction Yield because less fresh solvent water passes through each gram of grounds. Use [Bypass Brewing](/science/bypass-brewing/) intentionally when separating strength from EY.
