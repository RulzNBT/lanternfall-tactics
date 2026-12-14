// The twelve services: three acts (Breakfast, Lunch & Banquet, Midnight),
// four services each, twelve distinct maps and five objective kinds —
// rout, seize, survive, collect the Golden Tickets and defeat the boss.
// Terrain characters are defined in config.js:
// . tile floor  C counter cover  ^ prep counter  ~ dish-pit sink
// = duckboard  # pantry shelf  F serving pass  e hot burner  s sauce spill
// f freezer frost  p flour cloud  b oil barrel (explosive)
// > conveyor belt (carries its rider east)  t golden ticket (collect)
// Chef spawns are keyed by roster id; foe spawns list type and tile.
// Some services call reinforcements at a fixed round — the objective
// says so, and a rout is not won until the wave has arrived and fallen.

export const ACTS = ["Act I — Breakfast", "Act II — Lunch & Banquet", "Act III — Midnight"];

const CREW_A = { mara: [3, 4], rocco: [2, 3], lina: [2, 6], theo: [1, 4], june: [2, 5],
  yuki: [3, 2], pia: [1, 6], bruno: [3, 6], hank: [1, 2], nina: [1, 7] };
const CREW_B = { mara: [2, 4], rocco: [1, 3], lina: [1, 6], theo: [1, 4], june: [2, 5],
  yuki: [2, 2], pia: [0, 5], bruno: [2, 6], hank: [0, 3], nina: [0, 6] };

export const CHAPTERS = [
  {
    title: "Service 1 — First Crack of Dawn",
    shortTitle: "Svc.1 Dawn",
    objective: "Rout every foe. Tomatoes explode when 86'd — finish them from range. Flank: +3 DMG.",
    winText: "Eggs are up, coffee is on. Breakfast is saved.",
    terrain: [
      ".C..p...f.C.", "....C..f..b.", "..^....f....", ".C.....#..C.",
      "......b.....", "....C...f.C.", "..C..p..f..^", ".....C....C.", ".^....b.....",
    ],
    heroes: CREW_A,
    enemies: [
      ["gremlin", 8, 3], ["tomato", 8, 5], ["chili", 10, 4],
      ["gremlin", 9, 2], ["sprite", 9, 6], ["stockpot", 10, 6],
      ["tomato", 9, 4], ["gremlin", 10, 2], ["sprite", 11, 4], ["chili", 11, 7],
      ["gremlin", 8, 7], ["sprite", 11, 1],
    ],
    win: { kind: "rout" },
  },
  {
    title: "Service 2 — Lunch Rush at the Dish Pit",
    shortTitle: "Svc.2 Lunch Rush",
    objective: "Rout every foe. The duckboard is the only way over the dish pit.",
    winText: "Lunch is served. The dish pit sparkles again.",
    terrain: [
      ".C....~...C.", "....C.~..C..", "..^...~.....", ".C....~..#..",
      "......=.....", "....C.~..C..", "..C...~....^", ".....C~..C..", ".^....~.....",
    ],
    heroes: CREW_A,
    enemies: [
      ["gremlin", 8, 3], ["gremlin", 8, 5], ["chili", 10, 4],
      ["gremlin", 9, 2], ["sprite", 9, 6], ["stockpot", 10, 6],
      ["tomato", 9, 4], ["sprite", 10, 2], ["chili", 10, 7], ["stockpot", 11, 4],
      ["tomato", 8, 7], ["gremlin", 11, 1],
    ],
    win: { kind: "rout" },
  },
  {
    title: "Service 3 — Conveyor Brunch",
    shortTitle: "Svc.3 Conveyor",
    objective: "Collect 3 Golden Tickets (end a turn on one) or rout. The belt carries its rider east!",
    winText: "Tickets punched, brunch rolls out on the belt.",
    terrain: [
      ".C....C...t.", "....C....#..", "..^....C....", ".C...b....C.",
      "....>>>>....", "....C....t..", "..C...b...^.", ".....C..t.C.", ".^....C.....",
    ],
    heroes: CREW_A,
    enemies: [
      ["gremlin", 8, 3], ["tomato", 8, 5], ["chili", 10, 4],
      ["sprite", 9, 2], ["gremlin", 9, 6], ["stockpot", 10, 6],
      ["pepperimp", 10, 2], ["tomato", 9, 4], ["sprite", 11, 6],
      ["chili", 11, 3], ["gremlin", 7, 6],
    ],
    win: { kind: "collect", need: 3 },
  },
  {
    title: "Service 4 — Flour Power Bakery Brawl",
    shortTitle: "Svc.4 Bakery",
    objective: "Survive 6 rounds. Reinforcements crash in at round 3; flour clouds hide you.",
    winText: "The cake stands tall. Not one crumb out of place.",
    terrain: [
      ".p....C...p.", "....p....#..", "..^...p...C.", ".C......b...",
      ".....pp.....", "....C....b..", "..p....C..^.", ".....C...p..", ".^....C.....",
    ],
    heroes: CREW_A,
    enemies: [
      ["gremlin", 8, 2], ["tomato", 8, 5], ["chili", 10, 4],
      ["sprite", 9, 2], ["gremlin", 9, 6], ["stockpot", 10, 6],
      ["tomato", 9, 4], ["chili", 10, 2], ["phantom", 11, 6],
      ["pepperimp", 10, 7], ["gremlin", 8, 7],
    ],
    reinforcements: { round: 3, units: [["sprite", 11, 1], ["gremlin", 11, 7], ["tomato", 11, 4], ["stockpot", 11, 2]] },
    win: { kind: "survive", rounds: 6 },
  },
  {
    title: "Service 5 — Barista Barricade",
    shortTitle: "Svc.5 Barricade",
    objective: "Seize the Serving Pass (end a turn on it) or rout every foe.",
    winText: "Espresso flows, the queue melts away.",
    terrain: [
      ".C....#...C.", "...C....##..", "..^...C..b..", "....C....###",
      ".C..p...C.F#", "....^....###", "..C....C.b..", ".....C...^..", ".^....C.....",
    ],
    heroes: CREW_B,
    enemies: [
      ["gremlin", 7, 3], ["chili", 8, 2], ["sprite", 7, 6], ["tomato", 8, 5],
      ["stockpot", 10, 4], ["chili", 9, 7], ["gremlin", 6, 4], ["sprite", 6, 6],
      ["phantom", 10, 1], ["gremlin", 8, 4], ["tomato", 8, 6],
      ["pepperimp", 7, 0], ["sprite", 7, 1],
    ],
    win: { kind: "seize", x: 10, y: 4 },
  },
  {
    title: "Service 6 — Banquet: Seize the Pass",
    shortTitle: "Svc.6 Banquet",
    objective: "Seize the Serving Pass (end a turn on it) or rout every foe. It heals its holder.",
    winText: "The banquet goes out hot, course after course.",
    terrain: [
      ".C....C.....", "...C....##..", "..^...C.....", "....C....###",
      ".C......C.F#", "....^....###", "..C....C....", ".....C...^..", ".^....C.....",
    ],
    heroes: CREW_B,
    enemies: [
      ["gremlin", 7, 3], ["chili", 8, 2], ["sprite", 7, 6], ["gremlin", 8, 5],
      ["stockpot", 10, 4], ["chili", 9, 7], ["gremlin", 6, 4], ["sprite", 6, 6],
      ["chili", 7, 1], ["tomato", 8, 4], ["phantom", 10, 7], ["gremlin", 9, 2],
      ["moldgolem", 9, 6], ["pepperimp", 10, 1],
    ],
    win: { kind: "seize", x: 10, y: 4 },
  },
  {
    title: "Service 7 — Sushi Counter Showdown",
    shortTitle: "Svc.7 Sushi",
    objective: "Rout every foe. Phantoms chill; wasabi blinds. Barrels explode, belt shifts east!",
    winText: "Clean cuts, clear counter. The rice is perfect.",
    terrain: [
      ".C...f....C.", "....C..f.b..", "..^....f....", ".C...b...#..",
      ".....>>f....", "....C..f..C.", "..C...b...^.", ".....C..f.C.", ".^....C.....",
    ],
    heroes: CREW_A,
    enemies: [
      ["phantom", 10, 1], ["sprite", 8, 3], ["chili", 10, 4],
      ["gremlin", 8, 5], ["phantom", 9, 6], ["stockpot", 10, 6],
      ["tomato", 9, 4], ["sprite", 7, 6], ["chili", 10, 2], ["gremlin", 7, 2],
      ["stockpot", 11, 4], ["tomato", 8, 7], ["pepperimp", 11, 2],
      ["moldgolem", 9, 7],
    ],
    win: { kind: "rout" },
  },
  {
    title: "Service 8 — The Grease Fire",
    shortTitle: "Svc.8 Grease Fire",
    objective: "Defeat the Grease Fire. It ignites its floor and ENRAGES below half HP (+3 ATK).",
    winText: "The flames die down. Someone opens a window.",
    terrain: [
      ".C...#...b..", "....C...e...", "..^....##e..", ".C...e....#.",
      "......b..F..", "....C...e...", "..C..#...b..", ".....C..s.^.", ".^....C.....",
    ],
    heroes: CREW_B,
    enemies: [
      ["greasefire", 9, 4], ["stockpot", 8, 3], ["sprite", 8, 5], ["chili", 10, 2],
      ["tomato", 10, 6], ["gremlin", 7, 3], ["tomato", 7, 5], ["sprite", 6, 7],
      ["chili", 10, 7], ["phantom", 10, 4], ["gremlin", 8, 7], ["stockpot", 11, 6],
      ["pepperimp", 11, 2], ["moldgolem", 8, 6],
    ],
    win: { kind: "boss", cls: "greasefire" },
  },
  {
    title: "Service 9 — The Walk-In Freezer",
    shortTitle: "Svc.9 Freezer",
    objective: "Survive 6 rounds. Frost chills whoever lingers; foes thaw out at round 3.",
    winText: "You emerge frosty, victorious, and very awake.",
    terrain: [
      ".f....C..f..", "....f...f#..", "..^..f......", ".C....f..b..",
      ".....ff.....", "....C..f..C.", "..f....C.^..", ".....C..f...", ".^....f.....",
    ],
    heroes: CREW_A,
    enemies: [
      ["phantom", 10, 1], ["gremlin", 8, 3], ["chili", 10, 4],
      ["sprite", 8, 5], ["phantom", 9, 6], ["stockpot", 10, 6],
      ["gremlin", 9, 4], ["sprite", 10, 2], ["tomato", 8, 6],
      ["pepperimp", 11, 7], ["moldgolem", 9, 2],
    ],
    reinforcements: { round: 3, units: [["phantom", 11, 4], ["sprite", 11, 1], ["tomato", 11, 7], ["stockpot", 11, 6]] },
    win: { kind: "survive", rounds: 6 },
  },
  {
    title: "Service 10 — The Moldy Cellar",
    shortTitle: "Svc.10 Cellar",
    objective: "Rout every foe. Mold Golems regrow 5 HP/turn. Pepper Imps blind chefs they hit.",
    winText: "The cellar smells of vinegar and victory.",
    terrain: [
      ".C..#....C..", "....C..p.#..", "..^....p....", ".C...b...C..",
      "....>>>>.F..", "....C..p..C.", "..C...b...^.", ".....C..p.C.", ".^....C.....",
    ],
    heroes: CREW_A,
    enemies: [
      ["moldgolem", 9, 4], ["gremlin", 8, 3], ["pepperimp", 10, 2],
      ["sprite", 8, 5], ["chili", 10, 6], ["stockpot", 10, 4],
      ["tomato", 9, 6], ["phantom", 11, 3], ["gremlin", 7, 6],
      ["pepperimp", 11, 6], ["moldgolem", 10, 7], ["sprite", 7, 2],
      ["chili", 11, 1],
    ],
    win: { kind: "rout" },
  },
  {
    title: "Service 11 — Golden Ticket Gala",
    shortTitle: "Svc.11 Gala",
    objective: "Collect 3 Golden Tickets (end a turn on one) or rout. Reinforcements at round 4!",
    winText: "Three tickets, one legendary gala.",
    terrain: [
      ".C....C...t.", "....C..f.#..", "..^....f....", ".C...b....C.",
      "....>>>>.t..", "....C..f..C.", "..C...b...^.", ".....C..t.C.", ".^....C.....",
    ],
    heroes: CREW_A,
    enemies: [
      ["phantom", 10, 1], ["sprite", 8, 3], ["chili", 10, 4],
      ["gremlin", 8, 5], ["moldgolem", 9, 6], ["stockpot", 10, 6],
      ["tomato", 9, 4], ["pepperimp", 10, 2], ["gremlin", 7, 2],
      ["sprite", 7, 6], ["chili", 11, 7], ["tomato", 8, 7],
    ],
    reinforcements: { round: 4, units: [["sprite", 11, 2], ["pepperimp", 11, 6], ["phantom", 11, 4], ["gremlin", 11, 7]] },
    win: { kind: "collect", need: 3 },
  },
  {
    title: "Service 12 — The Midnight Critic",
    shortTitle: "Svc.12 The Critic",
    objective: "Defeat the Midnight Critic. He ENRAGES below half HP (+3 ATK, +2 SPD). Entourage round 4.",
    winText: "Five stars. The Critic asks for the recipe.",
    terrain: [
      ".C...#....C.", "....C...e...", "..^....##e..", ".C...e....#.",
      "......e..F..", "....C...e...", "..C..#...e..", ".....C..s.^.", ".^....C.....",
    ],
    heroes: CREW_B,
    enemies: [
      ["critic", 9, 4], ["stockpot", 8, 3], ["sprite", 8, 5], ["chili", 10, 2],
      ["chili", 10, 6], ["gremlin", 7, 3], ["gremlin", 7, 5], ["sprite", 6, 7],
      ["phantom", 10, 4], ["tomato", 8, 4], ["pepperimp", 11, 6],
    ],
    reinforcements: { round: 4, units: [["sprite", 11, 2], ["chili", 11, 6], ["phantom", 11, 4]] },
    win: { kind: "boss", cls: "critic" },
  },
];
