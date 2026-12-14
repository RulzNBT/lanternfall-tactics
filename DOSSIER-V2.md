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

## Deep strengthening pass (14 Dec 2026, final round, user-approved)
Benchmark unchanged: median title claim 6 classes / 5 missions / 5 maps /
3 chapters; board blind, top 1-10 not visible, no winner pattern claimed.
A literal 100x the strongest unseen entry is not a real quantity; what
was built is the furthest measurable depth in code and on screen:
- 9 -> 12 services / 12 maps, 3 acts of 4 (2.4x median mission/map claims).
- 8 -> 10 chef classes fielded (+ Pitmaster Hank, smoke-ring cover;
  Fry Cook Nina, hot-oil simmer), 8 -> 10 foe kinds (+ Mold Golem,
  regrows 5 HP/turn; Pepper Imp, blinds chefs it hits),
  11 -> 13 terrains (+ conveyor belt, Golden Ticket), 8 -> 10 abilities.
- New decision systems, all priced in forecast/log: FLANKED adjacency
  (+3 DMG, +10 hit) vs SUPPORTED (+1 DEF); boss ENRAGE below half HP
  (+3 ATK, +2 SPD, announced, badge + effective ATK/SPD on the card);
  conveyor belts carry their rider 1 tile east at end of turn; new
  objective kind: collect 3 Golden Tickets (5 objective kinds total).
- Foes harden per service (+2 HP every third, +1 ATK every fourth),
  matching chef level-up carry.
Verification: 36/36 Node mechanic tests (new + old systems); AI-vs-AI
(chefs on basic attacks only) ends all 12 services, hero win 58-100%
per service with 2.6-7.6 chefs standing; real browser gameplay via
CDP through enemy turns, 0 console errors; 4 fresh 1280x720 screenshots
inspected from disk (cover LETHAL 17 DMG flanked+seasoned on the belt,
Hot Oil Arc targeting at the ticket gala, ENRAGED Critic counter 15x2,
Campaign Complete 12/12, 10/10 chefs). Kit check 16 passed 0 failed
with the previous 10-session bundle (authorship 85.1% until the
coordinator rebundles with this session's usage rows after the turn).
Not proven: 100x or 3x the strongest unseen entry — the board is
blind; proven is the measured depth above vs the visible distribution
(2.4x median missions/maps, 1.67x median classes, systems the median
title does not claim at all).

## Core-clarity pass (14 Dec 2026, branch; fishing lesson)
The submitted build added systems around the tactics core; this pass
adds none. It makes the core decision legible at thumbnail size and
moves peripheral systems off the surface (all remain in code):
- Board enlarged (tile 68 -> 71, board 852x639), units scaled up,
  grid/checker contrast raised, HP pills enlarged.
- Move overlay: saturated teal + white-ringed dots; attack tiles:
  red fill + white-backed corner brackets; hittable foes: thick
  white/red rings. Intent chips: white/red, drawn above all units.
- Turn order: next 9 full-name chips + "+N more" (was 24 truncated).
- Objective: win condition as one bold auto-fit line; detail second.
  Heat meter hidden until ON FIRE actually changes damage (+2).
- Forecast: DMG/HIT/CRIT enlarged, LETHAL badge, counter and combo
  chips enlarged, decision hint; duplicate hit/crit header removed.
- Log: 3 large entries (was 5 micro), depth claim + controls once,
  micro-text footer removed; Sound/Restart slimmed.
Depth numbers unchanged and still derived: 12 services, 10 chefs,
10 foes, 13 terrains, 10 abilities. Verified: 4 fresh 1280x720
screenshots inspected from disk, mechanic/AI simulation checks pass.
