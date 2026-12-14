// Combat maths and resolution: forecasts the player can trust, strikes
// with honest miss reasons, counterattacks, the five chef abilities and
// the combo statuses they set up — SEASONED (+4 on the next hit) and
// CHILLED (slower, so fast chefs strike twice).

import { classOf, manhattan, inBoard } from "./config.js";
import {
  terrainAt, unitAt, roll, pushLog, checkEnd, canHitFrom,
} from "./state.js";

function clampHit(value) {
  return Math.max(5, Math.min(100, Math.round(value)));
}

export function effectiveSpeed(unit) {
  return unit.spd - (unit.chilledTurns > 0 ? 4 : 0);
}

// One-directional forecast: attacker standing at (fromX, fromY) striking
// defender. dmgMult scales damage for abilities; flatBonus is the grill
// cook's charge. Terrain and combo modifiers are named so the forecast
// can explain itself before the player commits.
export function strikeForecast(state, attacker, defender, fromX, fromY, opts) {
  const options = opts || {};
  const dmgMult = options.dmgMult || 1;
  const flatBonus = options.flatBonus || 0;
  const defTerrain = terrainAt(state, defender.x, defender.y);
  const atkTerrain = terrainAt(state, fromX, fromY);
  const notes = [];

  let rawDamage = attacker.atk + flatBonus - defender.def - defTerrain.def;
  if (options.ignoreHalfDef) {
    rawDamage = attacker.atk + flatBonus -
      Math.floor((defender.def + defTerrain.def) / 2);
  }
  let damage = Math.max(1, Math.round(rawDamage * dmgMult));
  if (defender.seasoned) {
    damage += 4;
    notes.push("SEASONED: +4 combo damage");
  }
  if (defTerrain.def > 0) notes.push(defTerrain.name + " +" + defTerrain.def + " DEF");
  if (flatBonus > 0) notes.push("Charge +" + flatBonus + " DMG");

  let hit = attacker.hit - defTerrain.evade;
  if (defTerrain.evade > 0) notes.push(defTerrain.name + " +" + defTerrain.evade + " evade");
  if (atkTerrain.highGround && attacker.maxRange > 1) {
    hit += 10;
    notes.push("Prep counter +10 hit, +1 range");
  }
  if (options.ability) hit = 92 - Math.floor(defTerrain.evade / 2);

  const spdGap = effectiveSpeed(attacker) - effectiveSpeed(defender);
  const strikes = options.single ? 1 : (spdGap >= 4 ? 2 : 1);
  if (defender.chilledTurns > 0) notes.push("CHILLED foe is slower");
  if (strikes === 2) {
    notes.push("SPD " + effectiveSpeed(attacker) + " vs " +
      effectiveSpeed(defender) + ": strikes twice");
  }

  return {
    damage,
    critDamage: Math.floor(damage * 1.5) + 2,
    hit: clampHit(hit),
    crit: attacker.crit,
    strikes,
    lethal: damage * strikes >= defender.hp,
    notes,
    defTerrainName: defTerrain.name,
  };
}

// Full forecast including the counterattack, priced before committing.
export function forecast(state, attacker, defender, fromX, fromY, opts) {
  const options = opts || {};
  const attack = strikeForecast(state, attacker, defender, fromX, fromY, options);
  let counter = null;
  const defenderSurvives = attack.damage * attack.strikes < defender.hp;
  if (!options.noCounter && defenderSurvives &&
      canHitFrom(state, defender, defender.x, defender.y,
        { x: fromX, y: fromY })) {
    // The counter forecast must price the attacker's tile, not its old one.
    counter = strikeForecast(state,
      defender,
      Object.assign({}, attacker, { x: fromX, y: fromY }),
      defender.x, defender.y, {});
    counter.defTerrainName = terrainAt(state, fromX, fromY).name;
  }
  return { attack, counter, fromX, fromY };
}

function applyDamage(state, target, amount, events, label) {
  target.hp -= amount;
  events.push({ unit: target, amount: -amount, label: label || String(amount) });
  if (target.hp <= 0 && target.alive) {
    target.hp = 0;
    target.alive = false;
    if (target.side === "enemy") state.foesFelled += 1;
    events.push({ unit: target, amount: 0, label: "86'D!" });
    pushLog(state, target.name + " is 86'd — off the menu!", target.side === "hero" ? "bad" : "good");
  }
}

function resolveStrikes(state, attacker, defender, fc, events, verb) {
  for (let i = 0; i < fc.strikes; i++) {
    if (!defender.alive) break;
    const hitRoll = roll(state);
    if (hitRoll > fc.hit) {
      const reason = fc.defTerrainName !== "Tile Floor" && fc.defTerrainName !== "Duckboard"
        ? fc.defTerrainName + " cover" : "a desperate dodge";
      events.push({ unit: defender, amount: 0, label: "MISS" });
      pushLog(state, attacker.name + " misses " + defender.name + " — " + reason +
        " (needed " + fc.hit + "% or less, rolled " + Math.ceil(hitRoll) + ").",
        attacker.side === "hero" ? "bad" : "good");
      continue;
    }
    const critRoll = roll(state);
    const isCrit = critRoll <= fc.crit;
    const damage = isCrit ? fc.critDamage : fc.damage;
    if (defender.seasoned) {
      defender.seasoned = false;
      pushLog(state, "Seasoned combo! " + defender.name + " takes +4 extra.", "good");
    }
    pushLog(state, attacker.name + " " + verb + " " + defender.name + " for " +
      damage + (isCrit ? " — CRITICAL!" : "."),
      attacker.side === "hero" ? "good" : "bad");
    if (isCrit) events.push({ unit: attacker, amount: 0, label: "CRIT!", crit: true });
    applyDamage(state, defender, damage, events, String(damage));
    // The saucier seasons whatever the ladle touches.
    if (attacker.cls === "saucier" && defender.alive && !defender.seasoned) {
      defender.seasoned = true;
      events.push({ unit: defender, amount: 0, label: "SEASONED" });
      pushLog(state, defender.name + " is SEASONED — next hit deals +4.", "good");
    }
  }
}

// A basic attack plus counterattack. Returns floating-text events.
export function resolveAttack(state, attacker, defender, opts) {
  const options = opts || {};
  const events = [];
  const fc = forecast(state, attacker, defender, attacker.x, attacker.y, options);
  resolveStrikes(state, attacker, defender, fc.attack, events, "hits");
  if (defender.alive && fc.counter) {
    pushLog(state, defender.name + " counterattacks!", "info");
    const counterFc = strikeForecast(state, defender, attacker,
      defender.x, defender.y, {});
    resolveStrikes(state, defender, attacker, counterFc, events, "counters");
  }
  checkEnd(state);
  return events;
}

// ---- Abilities -----------------------------------------------------------
// Each ability declares how it targets and what it does. Targeting kinds:
// "self" (pan slam), "foe" (kebab), "tile" (sugar storm, sauce splash),
// "ally" (service).

export function abilityTargetKind(unit) {
  const id = classOf(unit).ability.id;
  if (id === "panslam") return "self";
  if (id === "kebab") return "foe";
  if (id === "service") return "ally";
  return "tile";
}

// Tiles painted gold while aiming an ability at (tx, ty).
export function abilityArea(state, unit, tx, ty) {
  const id = classOf(unit).ability.id;
  const tiles = [];
  if (id === "panslam") {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (inBoard(unit.x + dx, unit.y + dy)) tiles.push({ x: unit.x + dx, y: unit.y + dy });
    }
  } else if (id === "kebab") {
    tiles.push({ x: tx, y: ty });
    const dx = Math.sign(tx - unit.x), dy = Math.sign(ty - unit.y);
    if ((dx === 0) !== (dy === 0)) {
      const bx = tx + dx, by = ty + dy;
      if (inBoard(bx, by)) tiles.push({ x: bx, y: by });
    }
  } else if (id === "sugarstorm") {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (inBoard(tx + dx, ty + dy)) tiles.push({ x: tx + dx, y: ty + dy });
      }
    }
  } else if (id === "saucesplash") {
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (inBoard(tx + dx, ty + dy)) tiles.push({ x: tx + dx, y: ty + dy });
    }
  } else if (id === "service") {
    tiles.push({ x: tx, y: ty });
  }
  return tiles;
}

// Is (tx, ty) a legal aim point for this unit's ability right now?
export function abilityTargetLegal(state, unit, tx, ty) {
  const id = classOf(unit).ability.id;
  const dist = manhattan(unit.x, unit.y, tx, ty);
  if (id === "panslam") return true;
  if (id === "kebab") {
    const target = unitAt(state, tx, ty);
    return !!target && target.side !== unit.side &&
      dist >= unit.minRange && dist <= unit.maxRange &&
      (tx === unit.x || ty === unit.y);
  }
  if (id === "sugarstorm") return dist >= 2 && dist <= 3;
  if (id === "saucesplash") return dist >= 1 && dist <= 2;
  if (id === "service") {
    const target = unitAt(state, tx, ty);
    return !!target && target.side === unit.side && dist <= 2 &&
      target.hp < target.maxHp;
  }
  return false;
}

export function chargeBonus(unit) {
  return unit.cls === "grillcook" && unit.movedTiles >= 3 ? 4 : 0;
}

// Shove a foe one tile away from the slammer: onto a burner or spill if
// the tile is free, otherwise a +3 crash into whatever blocks it.
function shoveFoe(state, slammer, foe, events) {
  if (!foe.alive) return;
  const dx = Math.sign(foe.x - slammer.x), dy = Math.sign(foe.y - slammer.y);
  const nx = foe.x + dx, ny = foe.y + dy;
  const dest = inBoard(nx, ny) ? terrainAt(state, nx, ny) : null;
  if (dest && dest.passable && !unitAt(state, nx, ny)) {
    foe.x = nx; foe.y = ny;
    events.push({ unit: foe, amount: 0, label: "SHOVED!" });
    pushLog(state, foe.name + " is shoved onto the " + dest.name + "!", "good");
    checkEnd(state);
  } else {
    pushLog(state, foe.name + " crashes into the furniture (+3)!", "good");
    applyDamage(state, foe, 3, events, "CRASH 3");
  }
}

// Execute the ability aimed at (tx, ty). Sets cooldown; returns events.
export function resolveAbility(state, unit, tx, ty) {
  const ability = classOf(unit).ability;
  const events = [];
  unit.cooldown = ability.cooldown;
  const foesIn = (tiles) => tiles
    .map((t) => unitAt(state, t.x, t.y))
    .filter((u) => u && u.side !== unit.side);

  if (ability.id === "panslam") {
    const foes = foesIn(abilityArea(state, unit, unit.x, unit.y));
    pushLog(state, unit.name + " unleashes Pan Slam!", "good");
    for (const foe of foes) {
      const fc = strikeForecast(state, unit, foe, unit.x, unit.y,
        { dmgMult: 0.7, single: true, ability: true });
      resolveStrikes(state, unit, foe, fc, events, "slams");
      shoveFoe(state, unit, foe, events);
    }
    if (!foes.length) pushLog(state, "Pan Slam finds no foe in reach.", "info");
  } else if (ability.id === "kebab") {
    const area = abilityArea(state, unit, tx, ty);
    pushLog(state, unit.name + " drives the kebab skewer through!", "good");
    area.forEach((tile, index) => {
      const foe = unitAt(state, tile.x, tile.y);
      if (!foe || foe.side === unit.side) return;
      const fc = strikeForecast(state, unit, foe, unit.x, unit.y, {
        dmgMult: index === 0 ? 1 : 0.7, single: true, ability: true,
        flatBonus: chargeBonus(unit),
      });
      resolveStrikes(state, unit, foe, fc, events, "skewers");
    });
  } else if (ability.id === "sugarstorm" || ability.id === "saucesplash") {
    const isSauce = ability.id === "saucesplash";
    pushLog(state, unit.name + (isSauce ? " splashes sauce everywhere!" : " calls a Sugar Storm!"), "good");
    const area = abilityArea(state, unit, tx, ty);
    for (const foe of foesIn(area)) {
      const fc = strikeForecast(state, unit, foe, unit.x, unit.y, {
        dmgMult: isSauce ? 1 : 0.6, single: true, ability: true,
        ignoreHalfDef: isSauce,
      });
      const before = foe.hp;
      resolveStrikes(state, unit, foe, fc, events, isSauce ? "sauces" : "frosts");
      if (foe.alive && foe.hp < before) {
        if (isSauce) {
          foe.seasoned = true;
          foe.burnTurns = 2;
          events.push({ unit: foe, amount: 0, label: "SEASONED" });
          pushLog(state, foe.name + " is SEASONED and simmering (2 turns).", "good");
        } else {
          foe.chilledTurns = 2;
          events.push({ unit: foe, amount: 0, label: "CHILLED" });
          pushLog(state, foe.name + " is CHILLED — fast chefs strike it twice.", "good");
        }
      }
    }
    if (isSauce) {
      for (const tile of area) {
        const ch = state.terrain[tile.y][tile.x];
        if (ch === "." || ch === "C" || ch === "^") state.terrain[tile.y][tile.x] = "s";
      }
      pushLog(state, "Sauce spill spreads: slippery ground (+15 evade, slow).", "info");
    }
  } else if (ability.id === "service") {
    const ally = unitAt(state, tx, ty);
    if (ally) {
      const healed = Math.min(14, ally.maxHp - ally.hp);
      ally.hp += healed;
      ally.burnTurns = 0;
      ally.chilledTurns = 0;
      events.push({ unit: ally, amount: healed, label: "+" + healed });
      pushLog(state, unit.name + " rings the bell: Service! " + ally.name +
        " (+" + healed + " HP).", "good");
    }
  }
  checkEnd(state);
  return events;
}
