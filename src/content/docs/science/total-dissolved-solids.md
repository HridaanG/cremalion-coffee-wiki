---
title: "Total Dissolved Solids"
description: "Concentration of dissolved coffee solubles in a brewed cup, defining beverage strength, mouthfeel, and sensory intensity."
category: "science"
roast_tier: "Full City"
roast_points: 30
aliases: ["Total Dissolved Solids", "TDS", "Coffee Strength", "Refractometer TDS", "Beverage Concentration"]
prompts: ["brewing-science"]
specs:
  Filter Coffee Target: "1.25%–1.50% TDS (SCA Gold Cup: 1.15–1.35%)"
  Espresso Target: "8.0%–12.0% TDS (Turbo/Soup: 5.5–8.5%)"
  Measurement Method: "Optical refractive index (refractometer) at 20 °C"
  Primary Driver: "Brew ratio (coffee-to-water mass)"
  Relationship to EY: "EY (%) = (Beverage Mass × TDS%) / Dry Dose"
  Water Baseline: "Brew water mineral TDS subtracted for coffee-only TDS"
---

**Total Dissolved Solids (TDS)** quantifies the exact concentration—by weight percentage—of coffee compounds dissolved in your finished cup. If a `250g` pour-over measures `1.38% TDS`, then `98.62%` of the cup is water and `1.38%` (`3.45g`) is dissolved coffee solubles. While [Extraction Yield](/science/extraction-yield/) tells you *what* flavors you pulled out of the bean (sour vs. sweet vs. bitter), **TDS tells you how concentrated or diluted those flavors feel on your palate**.

## Optical Measurement & Brew Ratio Physics

Digital coffee refractometers shine light through a cooled, filtered sample (`20 °C`) and measure its refractive index—how sharply dissolved sugars, acids, and salts bend light. Crucially, **brew ratio** dominates TDS far more than grind size does:

- **Filter (`1:15` to `1:17`):** Typically yields `1.25–1.50% TDS`. Ultralight Nordic coffees like [SL28](/varietals/sl28/) or [Geisha](/varietals/geisha/) often shine at `1.25–1.35%`, where delicate jasmine and bergamot aromatics have room to breathe.
- **Immersion & [AeroPress](/brewing/aeropress/) (`1:12` to `1:14`):** Produces higher `1.50–1.80% TDS`, creating punchy body and syrupy texture without needing extreme extraction percentages.
- **Traditional [Espresso](/brewing/espresso/) (`1:2`):** Concentrates solubles to `8.5–11.5% TDS`, turning suspended oils and CO2 microbubbles into thick crema.

## Practical Dial-In & Target Calibration

- **Too Intense / Muddy (`>1.55%` filter TDS):** Dilute with a small splash of `70 °C` brew water (see [Bypass Brewing](/science/bypass-brewing/)) or widen your brew ratio from `1:15` to `1:16.5`.
- **Too Watery / Tea-Like (`<1.18%` filter TDS):** Tighten your ratio from `1:17` to `1:15.5`, or verify you aren't losing extraction to coarse grinds and cold slurry temperatures.
- **Zeroing Properly:** Always calibrate your refractometer with the **exact brew water** you used—not distilled water—if your water carries `80–150 ppm` of [General Hardness](/science/general-hardness/) and [Water Alkalinity](/science/water-alkalinity/).

## Common Pitfalls & Troubleshooting

- **Suspended Fines Skewing Readings:** Unfiltered samples from a [French Press](/brewing/french-press/) or espresso contain undissolved insoluble micro-fines and emulsified oils that scatter light and inflate TDS readings by `0.2–0.8%`. Always pass samples through a `0.45 µm` syringe filter before measuring.
- **Thermal Drift on the Prism:** Dropping steaming `85 °C` coffee straight onto a refractometer prism causes evaporation and rapid temperature drift, artificially spiking TDS. Cool a `2 mL` sample in a small glass vial for 30 seconds before pipetting.
