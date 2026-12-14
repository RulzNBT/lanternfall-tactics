// Unit AI. Enemies weigh every reachable tile against every hero they
// could strike from it — expected damage, kill and weak-target bonuses,
// minus the counterattack they would eat and exposure — and otherwise
// advance toward the nearest hero, preferring cover. The same brain,
// pointed the other way, drives the headless balance simulation.

import { manhattan } from "./config.js";
import {
  reachableTiles, terrainAt, canHitFrom, livingHeroes, livingEnemies,
} from "./state.js";
import { strikeForecast } from "./combat.js";

function expectedDamage(fc) {
  const normal = fc.damage * (1 - fc.crit / 100) + fc.critDamage * (fc.crit / 100);
  return normal * fc.strikes * (fc.hit / 100);
}

function scoreAttack(state, unit, tile, target) {
  const fc = strikeForecast(state, unit, target, tile.x, tile.y, {});
  let score = expectedDamage(fc) * 2;
  if (fc.damage * fc.strikes >= target.hp + target.shield) score += 40; // secure the kill
  score += (1 - target.hp / target.maxHp) * 14; // finish the wounded
  // Soft, high-value targets: the combo setters and supports.
  if (["saucier", "patissier", "barista", "sushichef", "frycook"].includes(target.cls)) score += 5;
  // Killing a rotten tomato up close splatters the killer's neighbours:
  // heroes avoid it, foes happily trade a tomato for chef HP.
  if (target.cls === "tomato" &&
      fc.damage * fc.strikes >= target.hp + target.shield) {
    const neighbours = state.units.filter((u) => u.alive &&
      Math.abs(u.x - target.x) + Math.abs(u.y - target.y) === 1);
    const alliesCaught = neighbours.filter((u) => u.side === unit.side).length;
    const foesCaught = neighbours.filter((u) => u.side !== unit.side).length;
    score += foesCaught * 6 - alliesCaught * 9;
  }
  // Price the counterattack honestly.
  if (fc.damage * fc.strikes < target.hp + target.shield &&
      canHitFrom(state, target, target.x, target.y, tile)) {
    const counter = strikeForecast(state,
      target, Object.assign({}, unit, { x: tile.x, y: tile.y }),
      target.x, target.y, {});
    score -= expectedDamage(counter) * 1.1;
    if (counter.damage * counter.strikes >= unit.hp + unit.shield) score -= 30;
  }
  // Cover and healing ground are worth standing on; frost and burners not.
  const terrain = terrainAt(state, tile.x, tile.y);
  score += terrain.def * 1.6 + terrain.evade * 0.09;
  if (terrain.heal) score += 4;
  if (terrain.burn) score -= 7;
  if (terrain.frost) score -= 5;
  if (terrain.conveyor) score -= 3; // the belt will move the attacker east
  return score;
}

// Returns { moveTo: {x,y}, targetUid: number|null } for the unit's turn.
export function chooseAction(state, unit) {
  const foes = unit.side === "enemy" ? livingHeroes(state) : livingEnemies(state);
  if (!foes.length) return { moveTo: { x: unit.x, y: unit.y }, targetUid: null };
  const reachable = reachableTiles(state, unit);

  let best = null;
  for (const tile of reachable.values()) {
    if (tile.occupied) continue;
    for (const foe of foes) {
      if (!canHitFrom(state, unit, tile.x, tile.y, foe)) continue;
      const score = scoreAttack(state, unit, tile, foe);
      if (!best || score > best.score) {
        best = { score, moveTo: { x: tile.x, y: tile.y }, targetUid: foe.uid };
      }
    }
  }
  if (best && best.score > -6) return best;

  // No worthwhile strike: close the distance, favouring cover and
  // avoiding hot burners. Bosses hold their ground until heroes near.
  const nearest = foes.reduce((a, b) =>
    manhattan(unit.x, unit.y, a.x, a.y) <= manhattan(unit.x, unit.y, b.x, b.y) ? a : b);
  if (unit.cls === "critic" &&
      manhattan(unit.x, unit.y, nearest.x, nearest.y) > 5) {
    return { moveTo: { x: unit.x, y: unit.y }, targetUid: null };
  }
  let bestAdvance = null;
  for (const tile of reachable.values()) {
    if (tile.occupied) continue;
    const dist = Math.min(...foes.map((f) => manhattan(tile.x, tile.y, f.x, f.y)));
    const terrain = terrainAt(state, tile.x, tile.y);
    let score = -dist * 3 + terrain.def * 1.4 + terrain.evade * 0.08;
    if (terrain.heal) score += 3;
    if (terrain.burn) score -= 8;
    if (terrain.frost) score -= 5;
    if (terrain.conveyor) score -= 4;
    // Chefs hunting Golden Tickets run for the nearest uncollected one.
    if (unit.side === "hero" && state.chapter.win.kind === "collect") {
      let ticketDist = 99;
      for (let ty = 0; ty < state.terrain.length; ty++) {
        for (let tx = 0; tx < state.terrain[ty].length; tx++) {
          if (state.terrain[ty][tx] === "t") {
            ticketDist = Math.min(ticketDist,
              Math.abs(tile.x - tx) + Math.abs(tile.y - ty));
          }
        }
      }
      if (ticketDist < 99) score += (14 - ticketDist) * 2.2;
    }
    // A tomato wants to die in a crowd of its enemies.
    if (unit.cls === "tomato") {
      score += foes.filter((f) =>
        Math.abs(tile.x - f.x) + Math.abs(tile.y - f.y) === 1).length * 7;
    }
    // Ranged units keep a little breathing room.
    if (unit.minRange >= 2 && dist < 2) score -= 6;
    if (!bestAdvance || score > bestAdvance.score) {
      bestAdvance = { score, moveTo: { x: tile.x, y: tile.y }, targetUid: null };
    }
  }
  return bestAdvance || { moveTo: { x: unit.x, y: unit.y }, targetUid: null };
}
