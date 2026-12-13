// The three chapters. Terrain characters are defined in config.js:
// . meadow  T pinewood  ^ high hill  ~ river  = bridge  # ruin wall
// F lantern fort  e ember ground
// Hero spawns are keyed by roster id; enemy spawns list type and tile.

export const CHAPTERS = [
  {
    title: "Chapter 1 — The River Crossing",
    shortTitle: "Ch.1 River Crossing",
    objective: "Rout every foe. The bridge is the only way across the river — hold it, or rush it.",
    winText: "The crossing is yours. Lanterns are relit along the far bank.",
    terrain: [
      ".T....~...T.",
      "....T.~..T..",
      "..^...~.....",
      ".T....~..#..",
      "......=.....",
      "....T.~..T..",
      "..T...~....^",
      ".....T~..T..",
      ".^....~.....",
    ],
    heroes: { rowan: [3, 4], sella: [2, 3], bram: [2, 6], mira: [1, 4], odile: [2, 5] },
    enemies: [
      ["husk", 8, 3], ["husk", 8, 5], ["spitter", 10, 4],
      ["husk", 9, 2], ["shade", 9, 6], ["brute", 10, 6], ["husk", 9, 4], ["shade", 10, 2],
    ],
    win: { kind: "rout" },
  },
  {
    title: "Chapter 2 — Seize the Lantern Fort",
    shortTitle: "Ch.2 Lantern Fort",
    objective: "Seize the Lantern Fort: end a hero's turn standing on it — or rout every foe. The fort heals its holder.",
    winText: "The great lantern flares back to life over the valley.",
    terrain: [
      ".T....T.....",
      "...T....##..",
      "..^...T.....",
      "....T....###",
      ".T......T.F#",
      "....^....###",
      "..T....T....",
      ".....T...^..",
      ".^....T.....",
    ],
    heroes: { rowan: [2, 4], sella: [1, 3], bram: [1, 6], mira: [1, 4], odile: [2, 5] },
    enemies: [
      ["husk", 7, 3], ["spitter", 8, 2], ["shade", 7, 6], ["husk", 8, 5],
      ["brute", 10, 4], ["spitter", 9, 7], ["husk", 6, 4], ["shade", 6, 6], ["spitter", 7, 1],
    ],
    win: { kind: "seize", x: 10, y: 4 },
  },
  {
    title: "Chapter 3 — The Ashlord",
    shortTitle: "Ch.3 The Ashlord",
    objective: "Defeat The Ashlord. Ember ground burns whoever starts a turn on it — do not linger.",
    winText: "The Ashlord crumbles to cinders. Dawn returns to the valley.",
    terrain: [
      ".T...#....T.",
      "....T...e...",
      "..^....##e..",
      ".T...e....#.",
      "......e..F..",
      "....T...e...",
      "..T..#...e..",
      ".....T....^.",
      ".^....T.....",
    ],
    heroes: { rowan: [2, 4], sella: [1, 3], bram: [1, 6], mira: [1, 4], odile: [2, 5] },
    enemies: [
      ["ashlord", 9, 4], ["brute", 8, 3], ["shade", 8, 5], ["spitter", 10, 2],
      ["spitter", 10, 6], ["husk", 7, 3], ["husk", 7, 5], ["shade", 6, 7],
    ],
    win: { kind: "boss", cls: "ashlord" },
  },
];
