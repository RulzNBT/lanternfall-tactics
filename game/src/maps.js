// The three services. Terrain characters are defined in config.js:
// . tile floor  C counter cover  ^ prep counter  ~ dish-pit sink
// = duckboard  # pantry shelf  F serving pass  e hot burner  s sauce spill
// Chef spawns are keyed by roster id; foe spawns list type and tile.

export const CHAPTERS = [
  {
    title: "Service 1 — Lunch Rush at the Dish Pit",
    shortTitle: "Svc.1 Lunch Rush",
    objective: "Rout every foe. The duckboard is the only way over the dish pit — hold it, or rush it.",
    winText: "Lunch is served. The dish pit sparkles again.",
    terrain: [
      ".C....~...C.",
      "....C.~..C..",
      "..^...~.....",
      ".C....~..#..",
      "......=.....",
      "....C.~..C..",
      "..C...~....^",
      ".....C~..C..",
      ".^....~.....",
    ],
    heroes: { mara: [3, 4], rocco: [2, 3], lina: [2, 6], theo: [1, 4], june: [2, 5] },
    enemies: [
      ["gremlin", 8, 3], ["gremlin", 8, 5], ["chili", 10, 4],
      ["gremlin", 9, 2], ["sprite", 9, 6], ["stockpot", 10, 6], ["gremlin", 9, 4], ["sprite", 10, 2],
    ],
    win: { kind: "rout" },
  },
  {
    title: "Service 2 — Banquet: Seize the Pass",
    shortTitle: "Svc.2 Banquet",
    objective: "Seize the Serving Pass: end a chef's turn standing on it — or rout every foe. The pass heals its holder.",
    winText: "The banquet goes out hot, course after course.",
    terrain: [
      ".C....C.....",
      "...C....##..",
      "..^...C.....",
      "....C....###",
      ".C......C.F#",
      "....^....###",
      "..C....C....",
      ".....C...^..",
      ".^....C.....",
    ],
    heroes: { mara: [2, 4], rocco: [1, 3], lina: [1, 6], theo: [1, 4], june: [2, 5] },
    enemies: [
      ["gremlin", 7, 3], ["chili", 8, 2], ["sprite", 7, 6], ["gremlin", 8, 5],
      ["stockpot", 10, 4], ["chili", 9, 7], ["gremlin", 6, 4], ["sprite", 6, 6], ["chili", 7, 1],
    ],
    win: { kind: "seize", x: 10, y: 4 },
  },
  {
    title: "Service 3 — The Midnight Critic",
    shortTitle: "Svc.3 The Critic",
    objective: "Defeat the Midnight Critic. Hot burners scorch whoever starts a turn on them — shove foes on, never linger.",
    winText: "Five stars. The Critic asks for the recipe.",
    terrain: [
      ".C...#....C.",
      "....C...e...",
      "..^....##e..",
      ".C...e....#.",
      "......e..F..",
      "....C...e...",
      "..C..#...e..",
      ".....C..s.^.",
      ".^....C.....",
    ],
    heroes: { mara: [2, 4], rocco: [1, 3], lina: [1, 6], theo: [1, 4], june: [2, 5] },
    enemies: [
      ["critic", 9, 4], ["stockpot", 8, 3], ["sprite", 8, 5], ["chili", 10, 2],
      ["chili", 10, 6], ["gremlin", 7, 3], ["gremlin", 7, 5], ["sprite", 6, 7],
    ],
    win: { kind: "boss", cls: "critic" },
  },
];
