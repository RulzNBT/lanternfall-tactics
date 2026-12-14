// ORDER UP! — Kitchen Brigade Tactics. Shared constants, chef and foe
// tables, and kitchen terrain rules. Everything the rest of the game
// needs to agree on lives here so combat, AI and rendering never drift.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const COLS = 12;
export const ROWS = 9;
export const TILE = 71;
export const BOARD_X = 16;
export const BOARD_Y = 74;
export const HUD_X = 884;
export const HUD_W = 380;

export const COLORS = {
  ink: "#33241a",
  dim: "#7a5c48",
  tomato: "#d93a2b",
  tomatoDeep: "#a8271b",
  teal: "#177e7a",
  tealDeep: "#0f5c59",
  cream: "#fff6e3",
  panel: "rgba(255, 248, 232, 0.97)",
  panelEdge: "#d8b98a",
  hero: "#177e7a",
  foe: "#d93a2b",
  moveFill: "rgba(18, 165, 155, 0.58)",
  moveEdge: "rgba(15, 92, 89, 0.9)",
  atkFill: "rgba(217, 58, 43, 0.52)",
  atkEdge: "rgba(217, 58, 43, 0.95)",
  abilityFill: "rgba(245, 140, 20, 0.62)",
  abilityEdge: "rgba(184, 110, 10, 0.95)",
  good: "#2e7d32",
  bad: "#c62828",
};

// Terrain keyed by the single character used in the service maps.
// def/evade protect whoever stands on the tile; cost is movement points.
export const TERRAIN = {
  ".": { name: "Tile Floor", cost: 1, def: 0, evade: 0, passable: true },
  C: { name: "Counter Cover", cost: 2, def: 2, evade: 18, passable: true },
  "^": { name: "Prep Counter", cost: 2, def: 1, evade: 8, passable: true, highGround: true },
  "~": { name: "Dish-Pit Sink", cost: 99, def: 0, evade: 0, passable: false },
  "=": { name: "Duckboard", cost: 1, def: 0, evade: 0, passable: true },
  "#": { name: "Pantry Shelf", cost: 99, def: 0, evade: 0, passable: false },
  F: { name: "Serving Pass", cost: 1, def: 3, evade: 12, passable: true, heal: 4 },
  e: { name: "Hot Burner", cost: 1, def: 0, evade: 0, passable: true, burn: 3 },
  s: { name: "Sauce Spill", cost: 2, def: 0, evade: 15, passable: true },
  f: { name: "Freezer Frost", cost: 2, def: 0, evade: 10, passable: true, frost: true },
  p: { name: "Flour Cloud", cost: 1, def: 1, evade: 25, passable: true, obscures: true },
  b: { name: "Oil Barrel", cost: 99, def: 0, evade: 0, passable: false, explosive: true },
  ">": { name: "Conveyor Belt", cost: 1, def: 0, evade: 5, passable: true, conveyor: 1 },
  t: { name: "Golden Ticket", cost: 1, def: 1, evade: 8, passable: true, ticket: true },
};

export const HERO_CLASSES = {
  headchef: {
    name: "Head Chef", weapon: "Cleaver & Pot Lid",
    hp: 34, atk: 11, def: 6, spd: 6, move: 4, minRange: 1, maxRange: 1,
    hit: 92, crit: 8, robe: "#d93a2b", trim: "#fff6e3",
    ability: { id: "panslam", name: "Pan Slam", cooldown: 3,
      text: "Slam every adjacent foe (70%) and shove it 1 tile. Blocked shove: +3 crash." },
  },
  grillcook: {
    name: "Grill Cook", weapon: "Kebab Skewer",
    hp: 28, atk: 10, def: 4, spd: 9, move: 6, minRange: 1, maxRange: 2,
    hit: 90, crit: 12, robe: "#177e7a", trim: "#e0f2f1",
    ability: { id: "kebab", name: "Kebab Skewer", cooldown: 3,
      text: "Pierce a foe and the foe behind it (70%). Moving 3+ tiles first adds +4 damage." },
  },
  patissier: {
    name: "Pâtissier", weapon: "Piping Bag",
    hp: 24, atk: 10, def: 3, spd: 8, move: 5, minRange: 2, maxRange: 3,
    hit: 94, crit: 15, robe: "#e77aa2", trim: "#fff0f5",
    ability: { id: "sugarstorm", name: "Sugar Storm", cooldown: 3,
      text: "Frost a 3x3 area (60%) and CHILL foes: slower, so fast chefs strike twice." },
  },
  saucier: {
    name: "Saucier", weapon: "Ladle & Sauce Pot",
    hp: 22, atk: 12, def: 2, spd: 7, move: 4, minRange: 1, maxRange: 2,
    hit: 88, crit: 10, robe: "#f5b041", trim: "#fff8e1",
    ability: { id: "saucesplash", name: "Sauce Splash", cooldown: 3,
      text: "Splash a cross of 5 tiles, SEASON foes (+4 next hit) and leave slippery spill." },
  },
  expediter: {
    name: "Expediter", weapon: "Serving Tray & Bell",
    hp: 30, atk: 8, def: 5, spd: 7, move: 5, minRange: 1, maxRange: 2,
    hit: 90, crit: 6, robe: "#5b7fb5", trim: "#eef3fb",
    ability: { id: "service", name: "Service!", cooldown: 2,
      text: "Restore 14 HP to a chef within 2 tiles and ring them back into shape." },
  },
  sushichef: {
    name: "Sushi Chef", weapon: "Yanagiba & Wasabi",
    hp: 24, atk: 11, def: 3, spd: 10, move: 5, minRange: 1, maxRange: 2,
    hit: 93, crit: 18, robe: "#264653", trim: "#e8f4f2",
    ability: { id: "wasabi", name: "Wasabi Bomb", cooldown: 3,
      text: "Burst a cross of 5 tiles (60%) and BLIND foes: -35 hit for 2 turns." },
  },
  barista: {
    name: "Barista", weapon: "Portafilter & Steam Wand",
    hp: 26, atk: 9, def: 4, spd: 8, move: 5, minRange: 1, maxRange: 2,
    hit: 91, crit: 10, robe: "#6d4c2f", trim: "#f7ead9",
    ability: { id: "espresso", name: "Double Espresso", cooldown: 3,
      text: "A chef within 2 tiles heals 6, shakes off chill/blind and is HASTED: +4 SPD, +2 move, 2 turns." },
  },
  pitmaster: {
    name: "Pitmaster", weapon: "Smoker & Tongs",
    hp: 30, atk: 10, def: 4, spd: 6, move: 4, minRange: 1, maxRange: 2,
    hit: 90, crit: 8, robe: "#7a3b2e", trim: "#f7e3d9",
    ability: { id: "smokering", name: "Smoke Ring", cooldown: 3,
      text: "Smoke a cross of 5 tiles (60%), half-blind foes and leave flour-cloud cover." },
  },
  frycook: {
    name: "Fry Cook", weapon: "Fry Basket & Oil",
    hp: 26, atk: 11, def: 3, spd: 9, move: 5, minRange: 1, maxRange: 2,
    hit: 91, crit: 12, robe: "#e8a13a", trim: "#fff3d9",
    ability: { id: "hotoil", name: "Hot Oil Arc", cooldown: 3,
      text: "Arc hot oil over a cross of 5 tiles (80%): foes SIMMER for 2 turns, barrels ignite." },
  },
  baker: {
    name: "Baker", weapon: "Rolling Pin & Sourdough",
    hp: 32, atk: 10, def: 5, spd: 5, move: 4, minRange: 1, maxRange: 1,
    hit: 90, crit: 8, robe: "#c98d54", trim: "#fdf3e0",
    ability: { id: "shield", name: "Sourdough Shield", cooldown: 3,
      text: "A chef within 2 tiles gains a 12-point crust shield and heals 4." },
  },
};

export const ENEMY_TYPES = {
  gremlin: {
    name: "Grease Gremlin", weapon: "Soggy Spatula",
    hp: 28, atk: 11, def: 3, spd: 5, move: 4, minRange: 1, maxRange: 1,
    hit: 88, crit: 5, robe: "#6a9a3f", trim: "#e6f2d8",
  },
  chili: {
    name: "Chili Imp", weapon: "Hot-Sauce Sneeze",
    hp: 24, atk: 11, def: 2, spd: 6, move: 4, minRange: 2, maxRange: 3,
    hit: 86, crit: 8, robe: "#c62828", trim: "#ffe0d6",
  },
  stockpot: {
    name: "Stockpot Brute", weapon: "Cast-Iron Slam",
    hp: 50, atk: 14, def: 6, spd: 4, move: 3, minRange: 1, maxRange: 1,
    hit: 84, crit: 5, robe: "#7d8a99", trim: "#e8eef4",
  },
  sprite: {
    name: "Paring Sprite", weapon: "Twin Paring Knives",
    hp: 24, atk: 11, def: 2, spd: 11, move: 6, minRange: 1, maxRange: 1,
    hit: 92, crit: 25, robe: "#8e6cc8", trim: "#efe7fb",
  },
  critic: {
    name: "The Midnight Critic", weapon: "One-Star Review",
    hp: 84, atk: 16, def: 7, spd: 8, move: 4, minRange: 1, maxRange: 2,
    hit: 90, crit: 15, robe: "#2e2a4f", trim: "#f5b041", boss: true,
  },
  tomato: {
    name: "Rotten Tomato", weapon: "Splatter Charge",
    hp: 20, atk: 10, def: 1, spd: 7, move: 5, minRange: 1, maxRange: 1,
    hit: 88, crit: 10, robe: "#e4572e", trim: "#ffe3d6",
  },
  phantom: {
    name: "Freezer Phantom", weapon: "Brain-Freeze Beam",
    hp: 26, atk: 11, def: 3, spd: 9, move: 5, minRange: 2, maxRange: 3,
    hit: 90, crit: 12, robe: "#4fa8c9", trim: "#e3f6fc",
  },
  moldgolem: {
    name: "Mold Golem", weapon: "Spore Slam",
    hp: 58, atk: 12, def: 7, spd: 3, move: 3, minRange: 1, maxRange: 1,
    hit: 85, crit: 5, robe: "#5f7a4a", trim: "#e3eed3",
  },
  pepperimp: {
    name: "Pepper Imp", weapon: "Pepper-Mill Sneeze",
    hp: 22, atk: 10, def: 2, spd: 10, move: 5, minRange: 2, maxRange: 3,
    hit: 90, crit: 14, robe: "#3d3d3d", trim: "#f2e3c9",
  },
  greasefire: {
    name: "The Grease Fire", weapon: "Flashover",
    hp: 54, atk: 13, def: 4, spd: 6, move: 4, minRange: 1, maxRange: 2,
    hit: 87, crit: 10, robe: "#ff7b1c", trim: "#ffe8d6", boss: true,
  },
};

export const HERO_ROSTER = [
  { id: "mara", cls: "headchef", name: "Mara" },
  { id: "rocco", cls: "grillcook", name: "Rocco" },
  { id: "lina", cls: "patissier", name: "Lina" },
  { id: "theo", cls: "saucier", name: "Theo" },
  { id: "june", cls: "expediter", name: "June" },
  { id: "yuki", cls: "sushichef", name: "Yuki" },
  { id: "pia", cls: "barista", name: "Pia" },
  { id: "bruno", cls: "baker", name: "Bruno" },
  { id: "hank", cls: "pitmaster", name: "Hank" },
  { id: "nina", cls: "frycook", name: "Nina" },
];

// Depth numbers shown on screen and in the README derive from the
// tables above (special terrains exclude plain tile floor), so the
// claim can never drift from the code that implements it.
export const DEPTH = {
  chefs: Object.keys(HERO_CLASSES).length,
  foes: Object.keys(ENEMY_TYPES).length,
  terrains: Object.keys(TERRAIN).length - 1,
  abilities: Object.keys(HERO_CLASSES).length,
};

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

// Deterministic per-tile variation so the floor never looks flat,
// without any stored art.
export function tileHash(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}
