# Dossier V2 — different-family concept (distribution-mapped)

## Distribution evidence (official API, 14 Dec 2026 ~07:00 WIB)
- All 13,558 visible submission titles (competition endpoint) + the 8-entry
  blind-round sample (ranks 51-100, cover images inspected directly).
- Title themes: tactics 8,435; "Emberfall" alone 3,750; banner 3,191;
  ashen 2,143; lantern 509 + lanternfall 437; tidebound 491, tideglass 329,
  sunken 550, causeway 297. Light/fire/ember words in 7,176 titles,
  fantasy knight/magic 5,466, tide/water/sea 2,843, dark/gothic 3,260.
- Rare families: kitchen/food/chef 247 (1.8%), space/mech 109 (0.8%),
  train/rail 47 (0.35%), music 33 (0.24%), hex grid 11 (0.08%),
  isometric/3D claim 64 (0.47%).
- Depth claims in titles: 1,184 carry a number claim; median claim
  6 classes / 5 missions / 5 maps / 3 chapters; maxima are inflated
  (96 classes, 360 missions) and not credible at a glance.
- Sample covers (51-100): 7/8 top-down square grid, board left ~65%,
  dark navy HUD right/bottom, dense small text; 5/8 tide/flood with
  push-into-water drowning; harpoons, lanterns, ember fantasy repeat.
  Only 1 bright cute garden and 1 isometric 3D cover stand out.
  Common proof pattern: forecast panel with big DMG/HIT + LETHAL/KO,
  turn-order strip, objective line, combat log. Clutter is the norm.

## Gap / concept: ORDER UP! — Kitchen Brigade Tactics
A bright cream/teal/tomato kitchen at lunch rush. Five chefs with
unmistakable silhouettes (tall toque + cleaver, bandana + kebab skewer,
piping bag, ladle + sauce pot, serving tray) fight gremlins, chili
imps, a stockpot brute, knife sprites and the Midnight Critic across
3 services. Decision system differs from the tide/fantasy majority:
- SEASONED combo: the saucier marks a foe; the next hit on it deals
  +4 and consumes the mark (priced in the forecast).
- CHILLED combo: sugar storm slows a foe so faster chefs strike twice.
- PAN SLAM shoves foes 1 tile — into burners, spills or shelves (+3 crash).
- SAUCE SPLASH paints slippery spill terrain (evade, slow) that stays.
- Terrain is kitchen furniture: counter cover, raised prep counter
  (+range/hit), dish-pit sink (blocked), duckboard, shelf wall,
  serving pass (heal + seize), hot burner (burns), sauce spill.
- Enemy intent chips show each foe's target chef initial.
Clean sparse HUD, huge DMG/HIT forecast, numbers identical everywhere:
3 services, 5 chefs, 5 foe kinds, 8 terrain kinds, 12x9 grid.

## Build spec (checkable)
- [x] Complete loop: 3 services (rout / seize the pass / defeat the
      Critic), victory + defeat + campaign-complete screens, level-ups.
- [x] Initiative turn order visible; move (teal) + attack (red) overlays
      translucent, path preview, forecast with counter, HP before->after,
      LETHAL, terrain/combo notes named; miss reason in log.
- [x] Seasoned +4, Chilled double-strike, Pan Slam shove/crash, spill
      terrain creation, burner burn, pass heal — all real in combat code.
- [x] Enemy AI scores attacks/kills/counters/cover; intent chips drawn.
- [x] 5 chef silhouettes + 5 foe silhouettes distinct at thumbnail size.
- [x] Sound synth (sizzle/clang/bell), mute, keyboard + mouse.
- [x] 4 real 1280x720 screenshots: cover forecast+LETHAL+combo,
      ability AoE, boss counter forecast, campaign/service clear.
- [x] Files split by job with descriptive names; 0 console errors;
      AI-vs-AI simulation ends all 3 services.
Anti-patterns: dark navy HUD, tide/flood, lantern/ember fantasy,
dense micro-text, inflated depth numbers, title-only cover.

## Strengthening pass (14 Dec 2026, final round)
Benchmark from the distribution above: median title claim 6 classes /
5 missions / 5 maps / 3 chapters; board blind, top 1-10 not visible, so
no winner pattern is claimed. Depth was raised materially in code, not
just in the title, and every number on screen derives from the tables:
- 3 services -> 9 services / 9 maps / 3 acts (1.8x the median mission
  and map claims; 3x the previous build).
- 5 chef classes -> 8 fielded (Head Chef, Grill Cook, Pâtissier,
  Saucier, Expediter, Sushi Chef, Barista, Baker), each with its own
  silhouette, weapon and ability (1.33x the median class claim).
- 5 foe kinds -> 8, with behaviours: Rotten Tomatoes explode on death,
  Freezer Phantoms chill on hit, the Grease Fire ignites its floor.
- 8 terrains -> 11 (freezer frost chills, flour clouds obscure,
  oil barrels explode when caught by abilities, shoves or tomatoes).
- 4 combo systems -> 8 (season, chill, shove, spill, wasabi blind,
  espresso haste, sourdough shield, heat meter -> ON FIRE +2).
- Objectives: rout / seize / survive / boss, with announced
  reinforcements; a rout is not won until the wave has fallen.
- Fixes: objective panel overlap, intent chips now show the AI's actual
  chosen target, ally-ability targeting panel, kebab charge and shield
  priced in forecasts, all depth numbers derived from the tables.
Verification: AI-vs-AI simulation (chefs on basic attacks only, no
abilities) ends all 9 services; hero win rates 71-100% with 2.3-5.3
chefs standing, so a player using abilities and forecasts is favoured
but the final services can be lost. 28/28 mechanic tests pass.
Not proven: 3x the strongest unseen entry — the board is blind; what
is proven is the measured depth above against the visible distribution.
