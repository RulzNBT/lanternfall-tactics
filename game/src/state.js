// Game state: unit creation, the initiative queue, movement reachability
// (Dijkstra over terrain costs) and win/lose checks. No rendering here,
// so the same code can be driven headlessly for balance simulation.

import {
  COLS, ROWS, TERRAIN, HERO_CLASSES, ENEMY_TYPES, HERO_ROSTER,
  classOf, tileKey, manhattan, inBoard,
} from "./config.js";
import { CHAPTERS } from "./maps.js";

let nextUid = 1;

function makeUnit(side, cls, name, x, y, bonus) {
  const base = side === "hero" ? HERO_CLASSES[cls] : ENEMY_TYPES[cls];
  const hpBonus = bonus ? bonus.hp : 0;
  const atkBonus = bonus ? bonus.atk : 0;
  return {
    uid: nextUid++,
    side, cls, name, x, y,
    maxHp: base.hp + hpBonus,
    hp: base.hp + hpBonus,
    atk: base.atk + atkBonus,
    def: base.def, spd: base.spd, move: base.move,
    minRange: base.minRange, maxRange: base.maxRange,
    hit: base.hit, crit: base.crit,
    alive: true,
    cooldown: 0,
    burnTurns: 0,
    seasoned: false,
    chilledTurns: 0,
    movedTiles: 0,
    hasMoved: false,
    level: bonus ? bonus.level : 1,
  };
}

// carry: { heroId: {hp, atk, level} } level-up bonuses kept between chapters.
export function createGame(chapterIndex, carry) {
  const chapter = CHAPTERS[chapterIndex];
  const units = [];
  for (const hero of HERO_ROSTER) {
    const spawn = chapter.heroes[hero.id];
    const unit = makeUnit("hero", hero.cls, hero.name, spawn[0], spawn[1],
      carry ? carry[hero.id] : null);
    unit.heroId = hero.id;
    units.push(unit);
  }
  const nameCounts = {};
  for (const [cls, x, y] of chapter.enemies) {
    const baseName = ENEMY_TYPES[cls].name;
    nameCounts[cls] = (nameCounts[cls] || 0) + 1;
    const label = ENEMY_TYPES[cls].boss ? baseName
      : baseName + " " + String.fromCharCode(64 + nameCounts[cls]);
    units.push(makeUnit("enemy", cls, label, x, y, null));
  }
  const state = {
    chapterIndex,
    chapter,
    terrain: chapter.terrain.map((row) => row.split("")),
    units,
    round: 1,
    queue: [],
    log: [],
    foesFelled: 0,
    over: null, // "victory" | "defeat"
    rngState: (987654321 + chapterIndex * 12345) | 0,
  };
  state.queue = buildQueue(state);
  pushLog(state, chapter.title + " — " + chapter.objective, "info");
  return state;
}

// Initiative: fastest first; heroes win ties so the player opens exchanges.
export function buildQueue(state) {
  return state.units
    .filter((u) => u.alive)
    .sort((a, b) => (b.spd - a.spd) || (a.side === b.side ? a.uid - b.uid
      : a.side === "hero" ? -1 : 1))
    .map((u) => u.uid);
}

export function unitById(state, uid) {
  return state.units.find((u) => u.uid === uid) || null;
}

export function currentUnit(state) {
  while (state.queue.length) {
    const unit = unitById(state, state.queue[0]);
    if (unit && unit.alive) return unit;
    state.queue.shift();
  }
  return null;
}

export function terrainAt(state, x, y) {
  if (!inBoard(x, y)) return TERRAIN["#"];
  return TERRAIN[state.terrain[y][x]];
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function livingHeroes(state) {
  return state.units.filter((u) => u.alive && u.side === "hero");
}

export function livingEnemies(state) {
  return state.units.filter((u) => u.alive && u.side === "enemy");
}

// Seeded RNG so screenshot poses and simulations are reproducible.
export function roll(state) {
  let s = state.rngState | 0;
  s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
  state.rngState = s | 0;
  return ((s >>> 0) % 10000) / 100;
}

// Dijkstra from the unit's tile. Friendly units may be passed through but
// not stopped on; foes block entirely. Returns Map key -> {x,y,cost,prev}.
export function reachableTiles(state, unit) {
  const result = new Map();
  const startKey = tileKey(unit.x, unit.y);
  result.set(startKey, { x: unit.x, y: unit.y, cost: 0, prev: null });
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const node = frontier.shift();
    const known = result.get(tileKey(node.x, node.y));
    if (!known || node.cost > known.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = node.x + dx, ny = node.y + dy;
      if (!inBoard(nx, ny)) continue;
      const terrain = terrainAt(state, nx, ny);
      if (!terrain.passable) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = node.cost + terrain.cost;
      if (cost > unit.move) continue;
      const key = tileKey(nx, ny);
      const existing = result.get(key);
      if (!existing || cost < existing.cost) {
        result.set(key, { x: nx, y: ny, cost, prev: tileKey(node.x, node.y) });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  // A unit may path through an ally but cannot end its move there:
  // flag occupied tiles instead of deleting them, which would break
  // the prev chain of every path routed through that tile.
  for (const tile of result.values()) {
    const occupant = unitAt(state, tile.x, tile.y);
    tile.occupied = !!(occupant && occupant.uid !== unit.uid);
  }
  return result;
}

export function pathTo(reachable, x, y) {
  const path = [];
  let key = tileKey(x, y);
  while (key) {
    const tile = reachable.get(key);
    if (!tile) return [];
    path.unshift({ x: tile.x, y: tile.y });
    key = tile.prev;
  }
  return path;
}

// Effective weapon range from a tile: high ground extends ranged weapons.
export function rangeFrom(state, unit, x, y) {
  let max = unit.maxRange;
  if (max > 1 && terrainAt(state, x, y).highGround) max += 1;
  return { min: unit.minRange, max };
}

export function canHitFrom(state, unit, fromX, fromY, target) {
  const dist = manhattan(fromX, fromY, target.x, target.y);
  const range = rangeFrom(state, unit, fromX, fromY);
  return dist >= range.min && dist <= range.max;
}

// Tiles the unit could strike from where it currently stands.
export function attackTiles(state, unit, fromX, fromY) {
  const tiles = [];
  const range = rangeFrom(state, unit, fromX, fromY);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const dist = manhattan(fromX, fromY, x, y);
      if (dist >= range.min && dist <= range.max) tiles.push({ x, y });
    }
  }
  return tiles;
}

export function pushLog(state, text, kind) {
  state.log.unshift({ text, kind: kind || "info" });
  if (state.log.length > 40) state.log.length = 40;
}

// Called when a unit's turn begins: cooldowns and chill tick, burners
// and simmer bite, the serving pass restores. Returns floater events.
export function startOfTurn(state, unit) {
  const events = [];
  unit.hasMoved = false;
  unit.movedTiles = 0;
  if (unit.cooldown > 0) unit.cooldown -= 1;
  if (unit.chilledTurns > 0) unit.chilledTurns -= 1;
  const terrain = terrainAt(state, unit.x, unit.y);
  if (terrain.burn) {
    unit.hp -= terrain.burn;
    events.push({ unit, amount: -terrain.burn, label: "Burner " + terrain.burn });
    pushLog(state, unit.name + " is scorched by the hot burner (" + terrain.burn + ").", "bad");
  }
  if (unit.burnTurns > 0 && unit.hp > 0) {
    unit.burnTurns -= 1;
    unit.hp -= 3;
    events.push({ unit, amount: -3, label: "Simmer 3" });
    pushLog(state, unit.name + " simmers for 3.", "bad");
  }
  if (terrain.heal && unit.hp > 0 && unit.hp < unit.maxHp) {
    const healed = Math.min(terrain.heal, unit.maxHp - unit.hp);
    unit.hp += healed;
    events.push({ unit, amount: healed, label: "+" + healed });
    pushLog(state, "The Serving Pass restores " + unit.name + " (+" + healed + ").", "good");
  }
  if (unit.hp <= 0 && unit.alive) {
    unit.hp = 0;
    unit.alive = false;
    if (unit.side === "enemy") state.foesFelled += 1;
    events.push({ unit, amount: 0, label: "FALLEN" });
    pushLog(state, unit.name + " falls.", unit.side === "hero" ? "bad" : "good");
  }
  checkEnd(state);
  return events;
}

export function checkEnd(state) {
  if (state.over) return state.over;
  if (livingHeroes(state).length === 0) {
    state.over = "defeat";
    pushLog(state, "The kitchen goes dark...", "bad");
    return state.over;
  }
  const win = state.chapter.win;
  if (win.kind === "rout" && livingEnemies(state).length === 0) state.over = "victory";
  if (win.kind === "boss" &&
      !state.units.some((u) => u.alive && u.cls === win.cls)) state.over = "victory";
  if (win.kind === "seize") {
    const holder = unitAt(state, win.x, win.y);
    if (holder && holder.side === "hero" && holder.seized) state.over = "victory";
    if (livingEnemies(state).length === 0) state.over = "victory";
  }
  if (state.over === "victory") pushLog(state, "Victory! " + state.chapter.winText, "good");
  return state.over;
}

export function describeUnit(unit) {
  const cls = classOf(unit);
  return unit.name + " · " + cls.name;
}
