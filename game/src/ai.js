// ai.js — enemy decision making. One job: pick the move+attack with the best expected outcome.
import { moveRange, alive, canHitFrom, terrainAt, dist } from './state.js';
import { forecast } from './combat.js';

/** Score every reachable tile x every hittable player; prefer kills, damage, safe ground. */
export function planEnemyTurn(s, unit) {
  const range = moveRange(s, unit);
  const players = alive(s, 'player');
  let best = null;
  for (const tile of range.values()) {
    const ground = terrainAt(s, tile.x, tile.y);
    const safety = ground.def * 1.2 + ground.evade * 0.05;
    for (const target of players) {
      if (!canHitFrom(s, unit, tile.x, tile.y, target)) continue;
      const f = forecast(s, unit, target, tile.x, tile.y);
      const expected = f.dmg * f.strikes * f.hit / 100;
      const killBonus = f.dmg * f.strikes >= target.hp ? 30 : 0;
      const weakBonus = (1 - target.hp / target.maxHp) * 6;
      const score = expected * 2 + killBonus + weakBonus + safety;
      if (!best || score > best.score) best = { score, x: tile.x, y: tile.y, target };
    }
  }
  if (best) return best;
  // No attack reachable: advance toward the nearest player, preferring cover.
  let advance = null;
  for (const tile of range.values()) {
    const nearest = Math.min(...players.map(p => Math.abs(p.x - tile.x) + Math.abs(p.y - tile.y)));
    const ground = terrainAt(s, tile.x, tile.y);
    const score = -nearest * 3 + ground.def + ground.evade * 0.04;
    if (!advance || score > advance.score) advance = { score, x: tile.x, y: tile.y, target: null };
  }
  return advance || { x: unit.x, y: unit.y, target: null };
}

export function nearestPlayerDistance(s, unit) {
  return Math.min(...alive(s, 'player').map(p => dist(p, unit)));
}
