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
    blindedTurns: 0,
    hastedTurns: 0,
    shield: 0,
    movedTiles: 0,
    hasMoved: false,
    level: bonus ? bonus.level : 1,
  };
}

function makeEnemy(cls, x, y, nameCounts, chapterIndex) {
  const baseName = ENEMY_TYPES[cls].name;
  nameCounts[cls] = (nameCounts[cls] || 0) + 1;
  const label = ENEMY_TYPES[cls].boss ? baseName
    : baseName + " " + String.fromCharCode(64 + nameCounts[cls]);
  // Foes harden as the campaign deepens (+2 HP every third service,
  // +1 ATK every fourth), matching the chefs' level-up carry.
  const bonus = { hp: Math.round((chapterIndex || 0) * 2 / 3),
    atk: Math.floor((chapterIndex || 0) / 4), level: 1 };
  return makeUnit("enemy", cls, label, x, y, bonus);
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
    units.push(makeEnemy(cls, x, y, nameCounts, chapterIndex));
  }
  const state = {
    chapterIndex,
    chapter,
    terrain: chapter.terrain.map((row) => row.split("")),
    units,
    nameCounts,
    round: 1,
    queue: [],
    log: [],
    foesFelled: 0,
    heat: 0, // KOs fill the heat meter; at 5 the kitchen is ON FIRE
    fireRound: -1,
    reinforcementsArrived: !chapter.reinforcements,
    ticketsCollected: 0,
    over: null, // "victory" | "defeat"
    rngState: (987654321 + chapterIndex * 12345) | 0,
  };
  state.queue = buildQueue(state);
  pushLog(state, chapter.title + " — " + chapter.objective, "info");
  return state;
}

// Chill slows, espresso hastes — both move initiative and decide who
// strikes twice, so every system reads speed through here.
// Boss phase: below half HP a boss ENRAGES (+3 ATK in combat, +2 SPD
// here). Derived from HP so a posed or wounded boss is always honest.
export function isEnraged(unit) {
  const cls = unit.side === "enemy" ? ENEMY_TYPES[unit.cls] : null;
  return !!(cls && cls.boss && unit.alive && unit.hp * 2 < unit.maxHp);
}

export function effectiveSpeed(unit) {
  return unit.spd - (unit.chilledTurns > 0 ? 4 : 0) +
    (unit.hastedTurns > 0 ? 4 : 0) + (isEnraged(unit) ? 2 : 0);
}

export function effectiveMove(unit) {
  return unit.move + (unit.hastedTurns > 0 ? 2 : 0);
}

// Initiative: fastest first; heroes win ties so the player opens exchanges.
export function buildQueue(state) {
  return state.units
    .filter((u) => u.alive)
    .sort((a, b) => (effectiveSpeed(b) - effectiveSpeed(a)) ||
      (a.side === b.side ? a.uid - b.uid : a.side === "hero" ? -1 : 1))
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
      if (cost > effectiveMove(unit)) continue;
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

// ---- Damage, death and explosions --------------------------------------
// One damage path for strikes, abilities, hazards and explosions, so a
// shield always absorbs, a tomato always bursts and the heat meter
// always counts — no matter what dealt the final point.

export function applyDamage(state, target, amount, events, label) {
  const wasEnraged = isEnraged(target);
  let remaining = amount;
  if (target.shield > 0 && remaining > 0) {
    const absorbed = Math.min(target.shield, remaining);
    target.shield -= absorbed;
    remaining -= absorbed;
    events.push({ unit: target, amount: 0, label: "SHIELD -" + absorbed });
    pushLog(state, target.name + "'s sourdough crust absorbs " + absorbed + ".",
      target.side === "hero" ? "good" : "info");
  }
  if (remaining > 0) {
    target.hp -= remaining;
    events.push({ unit: target, amount: -remaining, label: label || String(remaining) });
  }
  if (target.hp <= 0 && target.alive) killUnit(state, target, events);
  else if (!wasEnraged && isEnraged(target)) {
    events.push({ unit: target, amount: 0, label: "ENRAGED!" });
    pushLog(state, target.name + " is ENRAGED below half HP: +3 ATK, +2 SPD!", "bad");
  }
}

function killUnit(state, unit, events) {
  unit.hp = 0;
  unit.alive = false;
  events.push({ unit, amount: 0, label: unit.side === "enemy" ? "86'D!" : "FALLEN" });
  pushLog(state, unit.side === "enemy"
    ? unit.name + " is 86'd — off the menu!"
    : unit.name + " falls!", unit.side === "hero" ? "bad" : "good");
  if (unit.side === "enemy") {
    state.foesFelled += 1;
    state.heat += 1;
    if (state.heat >= 5) {
      state.heat = 0;
      state.fireRound = state.round;
      events.push({ unit, amount: 0, label: "ON FIRE!" });
      pushLog(state, "The kitchen is ON FIRE — chefs deal +2 damage this round!", "good");
    }
  }
  // A rotten tomato bursts over everyone adjacent, friend or foe,
  // and can set off oil barrels (which can set off more tomatoes).
  if (unit.cls === "tomato") {
    pushLog(state, unit.name + " bursts — splatter everywhere (5)!", "bad");
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = unit.x + dx, ny = unit.y + dy;
      if (!inBoard(nx, ny)) continue;
      if (state.terrain[ny][nx] === "b") explodeBarrel(state, nx, ny, events);
      const victim = unitAt(state, nx, ny);
      if (victim && victim.alive) applyDamage(state, victim, 5, events, "SPLAT 5");
    }
  }
}

// An oil barrel caught by an ability, a shove or a bursting tomato
// explodes over its cross for 6 and leaves plain floor behind.
export function explodeBarrel(state, x, y, events) {
  if (!inBoard(x, y) || state.terrain[y][x] !== "b") return;
  state.terrain[y][x] = ".";
  pushLog(state, "An oil barrel explodes (6 to the cross)!", "bad");
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx, ny = y + dy;
    if (!inBoard(nx, ny)) continue;
    const victim = unitAt(state, nx, ny);
    if (victim && victim.alive) {
      events.push({ unit: victim, amount: 0, label: "BOOM!" });
      applyDamage(state, victim, 6, events, "BOOM 6");
    }
    if ((dx || dy) && state.terrain[ny][nx] === "b") explodeBarrel(state, nx, ny, events);
  }
}

// The announced wave arrives at its round, on free tiles near its
// marked spawns. Returns floater events; the caller rebuilds the queue.
export function spawnReinforcements(state) {
  const wave = state.chapter.reinforcements;
  const events = [];
  if (!wave || state.reinforcementsArrived || state.round < wave.round) return events;
  state.reinforcementsArrived = true;
  for (const [cls, x, y] of wave.units) {
    let spot = null;
    for (let r = 0; r <= 3 && !spot; r++) {
      for (let dy = -r; dy <= r && !spot; dy++) {
        for (let dx = -r; dx <= r && !spot; dx++) {
          const nx = x + dx, ny = y + dy;
          if (inBoard(nx, ny) && terrainAt(state, nx, ny).passable &&
              !unitAt(state, nx, ny)) spot = { x: nx, y: ny };
        }
      }
    }
    if (!spot) continue;
    const unit = makeEnemy(cls, spot.x, spot.y, state.nameCounts, state.chapterIndex);
    state.units.push(unit);
    events.push({ unit, amount: 0, label: "REINFORCEMENT!" });
  }
  pushLog(state, "Reinforcements crash into the kitchen!", "bad");
  return events;
}

// Called when a unit's turn begins: cooldowns and statuses tick,
// burners and simmer bite, frost chills, the grease fire ignites its
// floor, the serving pass restores. Returns floater events.
export function startOfTurn(state, unit) {
  const events = [];
  unit.hasMoved = false;
  unit.movedTiles = 0;
  if (unit.cooldown > 0) unit.cooldown -= 1;
  if (unit.chilledTurns > 0) unit.chilledTurns -= 1;
  if (unit.blindedTurns > 0) unit.blindedTurns -= 1;
  if (unit.hastedTurns > 0) unit.hastedTurns -= 1;
  const terrain = terrainAt(state, unit.x, unit.y);
  if (terrain.frost && unit.alive) {
    unit.chilledTurns = Math.max(unit.chilledTurns, 2);
    events.push({ unit, amount: 0, label: "CHILLED" });
    pushLog(state, unit.name + " lingers on freezer frost and is CHILLED.", "bad");
  }
  if (unit.cls === "greasefire" && unit.alive) {
    const ch = state.terrain[unit.y][unit.x];
    if (ch === "." || ch === "s" || ch === "p") {
      state.terrain[unit.y][unit.x] = "e";
      pushLog(state, "The Grease Fire ignites the floor beneath it!", "bad");
    }
  }
  if (terrain.burn && unit.alive) {
    pushLog(state, unit.name + " is scorched by the hot burner (" + terrain.burn + ").", "bad");
    applyDamage(state, unit, terrain.burn, events, "Burner " + terrain.burn);
  }
  if (unit.burnTurns > 0 && unit.alive) {
    unit.burnTurns -= 1;
    pushLog(state, unit.name + " simmers for 3.", "bad");
    applyDamage(state, unit, 3, events, "Simmer 3");
  }
  if (unit.cls === "moldgolem" && unit.alive && unit.hp < unit.maxHp) {
    const regrown = Math.min(5, unit.maxHp - unit.hp);
    unit.hp += regrown;
    events.push({ unit, amount: regrown, label: "REGROW +" + regrown });
    pushLog(state, unit.name + " regrows mold (+" + regrown + " HP). Burst it down fast!", "bad");
  }
  if (terrain.heal && unit.alive && unit.hp < unit.maxHp) {
    const healed = Math.min(terrain.heal, unit.maxHp - unit.hp);
    unit.hp += healed;
    events.push({ unit, amount: healed, label: "+" + healed });
    pushLog(state, "The Serving Pass restores " + unit.name + " (+" + healed + ").", "good");
  }
  checkEnd(state);
  return events;
}

// End-of-turn tile systems, shared by the player flow, the AI turns and
// the headless simulation so they can never drift: the conveyor belt
// carries its rider one tile east (if that tile is free and passable),
// then a chef ending on a Golden Ticket collects it.
export function endOfTurnTiles(state, unit) {
  const events = [];
  if (!unit.alive) return events;
  const terrain = terrainAt(state, unit.x, unit.y);
  if (terrain.conveyor) {
    const nx = unit.x + terrain.conveyor, ny = unit.y;
    if (inBoard(nx, ny) && terrainAt(state, nx, ny).passable &&
        !unitAt(state, nx, ny)) {
      unit.x = nx;
      events.push({ unit, amount: 0, label: "CONVEYOR →" });
      pushLog(state, "The conveyor belt carries " + unit.name + " east onto the " +
        terrainAt(state, nx, ny).name + "!", unit.side === "hero" ? "info" : "bad");
    } else {
      pushLog(state, "The conveyor belt grinds under " + unit.name +
        " — the way east is blocked.", "info");
    }
  }
  if (unit.side === "hero" && state.terrain[unit.y][unit.x] === "t") {
    state.terrain[unit.y][unit.x] = ".";
    state.ticketsCollected += 1;
    const need = state.chapter.win.kind === "collect" ? state.chapter.win.need : 0;
    events.push({ unit, amount: 0, label: "TICKET " + state.ticketsCollected +
      (need ? "/" + need : "") + "!" });
    pushLog(state, unit.name + " collects a Golden Ticket (" +
      state.ticketsCollected + (need ? "/" + need : "") + ")!", "good");
  }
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
  const wavePending = !state.reinforcementsArrived;
  if (win.kind === "rout" && !wavePending &&
      livingEnemies(state).length === 0) state.over = "victory";
  if (win.kind === "boss" &&
      !state.units.some((u) => u.alive && u.cls === win.cls)) state.over = "victory";
  if (win.kind === "survive" && state.round > win.rounds) state.over = "victory";
  if (win.kind === "collect") {
    if (state.ticketsCollected >= win.need) state.over = "victory";
    if (!wavePending && livingEnemies(state).length === 0) state.over = "victory";
  }
  if (win.kind === "seize") {
    const holder = unitAt(state, win.x, win.y);
    if (holder && holder.side === "hero" && holder.seized) state.over = "victory";
    if (!wavePending && livingEnemies(state).length === 0) state.over = "victory";
  }
  if (state.over === "victory") pushLog(state, "Victory! " + state.chapter.winText, "good");
  return state.over;
}

export function describeUnit(unit) {
  const cls = classOf(unit);
  return unit.name + " · " + cls.name;
}
