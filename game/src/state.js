// state.js — game state creation, initiative queue, movement ranges. One job: rules of position.
import { CLASSES, TERRAIN, COLS, ROWS } from './config.js';
import { CHAPTERS } from './maps.js';

let nextId = 1;
export function makeUnit(side, cls, name, x, y, level = 1) {
  const c = CLASSES[cls];
  const grow = level - 1;
  return { id: nextId++, side, cls, name, x, y, px: x, py: y, level,
    maxHp: c.hp + grow * 3, hp: c.hp + grow * 3,
    atk: c.atk + grow, def: c.def + Math.floor(grow / 2), spd: c.spd,
    move: c.move, range: c.range, hit: c.hit, crit: c.crit,
    cd: 0, burn: 0, movedTiles: 0, flash: 0, dead: false };
}

export function createChapter(index, carryLevels = {}) {
  const ch = CHAPTERS[index];
  const units = [];
  for (const [cls, name, x, y] of ch.players)
    units.push(makeUnit('player', cls, name, x, y, carryLevels[name] || 1));
  for (const [cls, name, x, y] of ch.enemies)
    units.push(makeUnit('enemy', cls, name, x, y, 1 + Math.floor(index / 2)));
  const s = { chapter: index, title: ch.title, objective: ch.objective, kind: ch.kind,
    grid: ch.grid.map(r => r.split('')), units, round: 1, queue: [], turnPos: 0,
    phase: 'play', selected: null, hover: null, mode: 'move', log: [], floaters: [],
    banner: ch.title, bannerT: 2.2, result: null, shake: 0, time: 0, cursor: { x: 1, y: 4 },
    movedFrom: null, rngState: 1234567 + index * 99991, kills: 0 };
  rebuildQueue(s);
  log(s, ch.objective);
  return s;
}

export function log(s, text, kind = '') { s.log.unshift({ text, kind }); s.log = s.log.slice(0, 7); }
export function rng(s) { s.rngState = (s.rngState * 1103515245 + 12345) % 2147483648; return s.rngState / 2147483648; }

export function terrainAt(s, x, y) { return TERRAIN[s.grid[y][x]]; }
export function unitAt(s, x, y) { return s.units.find(u => !u.dead && u.x === x && u.y === y) || null; }
export function alive(s, side) { return s.units.filter(u => !u.dead && u.side === side); }
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;

export function rebuildQueue(s) {
  s.queue = s.units.filter(u => !u.dead)
    .sort((a, b) => b.spd - a.spd || (a.side === 'player' ? -1 : 1) || a.id - b.id)
    .map(u => u.id);
  s.turnPos = 0;
}
export function currentUnit(s) {
  while (s.turnPos < s.queue.length) {
    const u = s.units.find(v => v.id === s.queue[s.turnPos]);
    if (u && !u.dead) return u;
    s.turnPos++;
  }
  return null;
}

/** Dijkstra over terrain costs. Enemies block passage; allies may be passed, not shared. */
export function moveRange(s, unit) {
  const best = new Map([[unit.x + ',' + unit.y, { x: unit.x, y: unit.y, cost: 0, from: null }]]);
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const t = terrainAt(s, x, y);
      if (!t.pass) continue;
      const occ = unitAt(s, x, y);
      if (occ && occ.side !== unit.side) continue;
      const cost = cur.cost + t.cost;
      if (cost > unit.move) continue;
      const key = x + ',' + y, prev = best.get(key);
      if (!prev || cost < prev.cost) {
        best.set(key, { x, y, cost, from: cur.x + ',' + cur.y });
        frontier.push({ x, y, cost });
      }
    }
  }
  for (const [key, tile] of [...best]) {
    const occ = unitAt(s, tile.x, tile.y);
    if (occ && occ.id !== unit.id) best.delete(key);
  }
  return best;
}

export function pathTo(range, x, y) {
  const path = []; let key = x + ',' + y;
  while (key && range.has(key)) { const t = range.get(key); path.unshift({ x: t.x, y: t.y }); key = t.from; }
  return path;
}

/** Tiles a unit could strike from a given tile (range band, hill extends ranged weapons). */
export function attackTilesFrom(s, unit, x, y) {
  const [lo, hi0] = unit.range;
  const hi = hi0 + (hi0 > 1 && terrainAt(s, x, y).high ? 1 : 0);
  const tiles = [];
  for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
    const d = Math.abs(tx - x) + Math.abs(ty - y);
    if (d >= lo && d <= hi) tiles.push({ x: tx, y: ty });
  }
  return tiles;
}
export function canHitFrom(s, unit, x, y, target) {
  const [lo, hi0] = unit.range;
  const hi = hi0 + (hi0 > 1 && terrainAt(s, x, y).high ? 1 : 0);
  const d = Math.abs(target.x - x) + Math.abs(target.y - y);
  return d >= lo && d <= hi;
}
