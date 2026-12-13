// Lanternfall Tactics — shared constants, class tables and terrain rules.
// Everything the rest of the game needs to agree on lives here so that
// combat, AI and rendering can never drift apart.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const COLS = 12;
export const ROWS = 9;
export const TILE = 68;
export const BOARD_X = 24;
export const BOARD_Y = 88;
export const HUD_X = 864;
export const HUD_W = 392;

export const COLORS = {
  ink: "#eef3e4",
  dim: "#a9b8a4",
  gold: "#f2c14e",
  goldDeep: "#c98f1f",
  panel: "rgba(16, 28, 30, 0.92)",
  panelEdge: "#3d5a52",
  hero: "#3f7fbf",
  heroDark: "#274f7d",
  foe: "#b8433a",
  foeDark: "#7d2b26",
  moveFill: "rgba(86, 156, 255, 0.34)",
  moveEdge: "rgba(150, 198, 255, 0.85)",
  atkFill: "rgba(255, 84, 70, 0.17)",
  atkEdge: "rgba(255, 130, 115, 0.9)",
  abilityFill: "rgba(242, 193, 78, 0.38)",
  abilityEdge: "rgba(255, 222, 130, 0.95)",
  good: "#7fd08a",
  bad: "#ff8a7a",
};

// Terrain keyed by the single character used in the chapter maps.
// def/evade protect whoever stands on the tile; cost is movement points.
export const TERRAIN = {
  ".": { name: "Meadow", cost: 1, def: 0, evade: 0, passable: true },
  T: { name: "Pinewood", cost: 2, def: 2, evade: 18, passable: true },
  "^": { name: "High Hill", cost: 2, def: 1, evade: 8, passable: true, highGround: true },
  "~": { name: "River", cost: 99, def: 0, evade: 0, passable: false },
  "=": { name: "Bridge", cost: 1, def: 0, evade: 0, passable: true },
  "#": { name: "Ruin Wall", cost: 99, def: 0, evade: 0, passable: false },
  F: { name: "Lantern Fort", cost: 1, def: 3, evade: 12, passable: true, heal: 4 },
  e: { name: "Ember Ground", cost: 1, def: 0, evade: 0, passable: true, burn: 3 },
};

export const HERO_CLASSES = {
  vanguard: {
    name: "Vanguard", weapon: "Oathblade & Shield",
    hp: 34, atk: 11, def: 6, spd: 6, move: 4, minRange: 1, maxRange: 1,
    hit: 92, crit: 8, robe: "#4a7fb5", trim: "#d9e6f2",
    ability: { id: "cleave", name: "Cleave", cooldown: 3,
      text: "Strike every adjacent foe for 70% damage." },
  },
  lancer: {
    name: "Lancer", weapon: "Dawnlance",
    hp: 28, atk: 10, def: 4, spd: 9, move: 6, minRange: 1, maxRange: 2,
    hit: 90, crit: 12, robe: "#3f9e8f", trim: "#d8f0e6",
    ability: { id: "skewer", name: "Skewer", cooldown: 3,
      text: "Pierce a foe and the foe behind it (70%). Moving 3+ tiles first adds +4 damage." },
  },
  archer: {
    name: "Archer", weapon: "Yew Longbow",
    hp: 24, atk: 10, def: 3, spd: 8, move: 5, minRange: 2, maxRange: 3,
    hit: 94, crit: 15, robe: "#6d9e4a", trim: "#eef3d8",
    ability: { id: "volley", name: "Volley", cooldown: 3,
      text: "Rain arrows on a 3x3 area for 60% damage." },
  },
  mage: {
    name: "Pyre Mage", weapon: "Emberstaff",
    hp: 22, atk: 12, def: 2, spd: 7, move: 4, minRange: 1, maxRange: 2,
    hit: 88, crit: 10, robe: "#8a5fb5", trim: "#f0e2ff",
    ability: { id: "fireball", name: "Fireball", cooldown: 3,
      text: "Blast a cross of 5 tiles, set the ground smouldering and burn survivors." },
  },
  warden: {
    name: "Warden", weapon: "Lantern Mace",
    hp: 30, atk: 8, def: 5, spd: 7, move: 5, minRange: 1, maxRange: 2,
    hit: 90, crit: 6, robe: "#c9a24a", trim: "#fff3d0",
    ability: { id: "mend", name: "Mend", cooldown: 2,
      text: "Restore 14 HP to an ally within 2 tiles." },
  },
};

export const ENEMY_TYPES = {
  husk: {
    name: "Ash Husk", weapon: "Rusty Cleaver",
    hp: 24, atk: 10, def: 3, spd: 5, move: 4, minRange: 1, maxRange: 1,
    hit: 88, crit: 5, robe: "#8a5a4a", trim: "#d8c2b2",
  },
  spitter: {
    name: "Cinder Spitter", weapon: "Ember Glands",
    hp: 20, atk: 10, def: 2, spd: 6, move: 4, minRange: 2, maxRange: 3,
    hit: 86, crit: 8, robe: "#a06a3a", trim: "#f0d8ae",
  },
  brute: {
    name: "Cinder Brute", weapon: "Slag Maul",
    hp: 42, atk: 13, def: 6, spd: 4, move: 3, minRange: 1, maxRange: 1,
    hit: 84, crit: 5, robe: "#6e4a52", trim: "#d8bcc2",
  },
  shade: {
    name: "Smoke Shade", weapon: "Twin Ash Knives",
    hp: 20, atk: 10, def: 2, spd: 11, move: 6, minRange: 1, maxRange: 1,
    hit: 92, crit: 25, robe: "#4a4a66", trim: "#c2c2e0",
  },
  ashlord: {
    name: "The Ashlord", weapon: "Crownfire Blade",
    hp: 52, atk: 14, def: 7, spd: 8, move: 4, minRange: 1, maxRange: 2,
    hit: 90, crit: 15, robe: "#5e2430", trim: "#f2c14e", boss: true,
  },
};

export const HERO_ROSTER = [
  { id: "rowan", cls: "vanguard", name: "Rowan" },
  { id: "sella", cls: "lancer", name: "Sella" },
  { id: "bram", cls: "archer", name: "Bram" },
  { id: "mira", cls: "mage", name: "Mira" },
  { id: "odile", cls: "warden", name: "Odile" },
];

export function classOf(unit) {
  return unit.side === "hero" ? HERO_CLASSES[unit.cls] : ENEMY_TYPES[unit.cls];
}

export function tileKey(x, y) {
  return x + "," + y;
}

export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

export function inBoard(x, y) {
  return x >= 0 && y >= 0 && x < COLS && y < ROWS;
}

// Deterministic per-tile variation so the meadow never looks flat,
// without any stored art.
export function tileHash(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}
