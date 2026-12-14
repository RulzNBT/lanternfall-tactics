// Combat maths and resolution: forecasts the player can trust, strikes
// with honest miss reasons, counterattacks, the ten chef abilities and
// the combo statuses they set up — SEASONED (+4 on the next hit),
// CHILLED (slower, so fast chefs strike twice), BLINDED (-35 hit),
// HASTED (+4 SPD, +2 move), sourdough shields, the heat meter, flanked
// and supported adjacency, and boss enrage below half HP.

import { classOf, manhattan, inBoard } from "./config.js";
import {
  terrainAt, unitAt, roll, pushLog, checkEnd, canHitFrom,
  effectiveSpeed, applyDamage, explodeBarrel, isEnraged,
} from "./state.js";

export { effectiveSpeed };

function clampHit(value) {
  return Math.max(5, Math.min(100, Math.round(value)));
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

  // Adjacency decisions, priced before committing: a defender with one
  // of the attacker's allies beside it is FLANKED (+3 DMG, +10 hit); a
  // defender with its own ally beside it is SUPPORTED (+1 DEF). Basic
  // strikes and counters only — area abilities do not flank.
  const adjacent = (x, y, side, excludeUid) => state.units.some((u) =>
    u.alive && u.side === side && u.uid !== excludeUid &&
    Math.abs(u.x - x) + Math.abs(u.y - y) === 1);
  const flanked = !options.ability &&
    adjacent(defender.x, defender.y, attacker.side, attacker.uid);
  const supported = !options.ability &&
    adjacent(defender.x, defender.y, defender.side, defender.uid);
  const enraged = isEnraged(attacker);
  const enrageBonus = enraged ? 3 : 0;
  if (flanked) notes.push("FLANKED +3 DMG, +10 hit");
  if (supported) notes.push("SUPPORTED +1 DEF");
  if (enraged) notes.push("ENRAGED +3 ATK");

  let rawDamage = attacker.atk + flatBonus + enrageBonus +
    (flanked ? 3 : 0) - defender.def - defTerrain.def - (supported ? 1 : 0);
  if (options.ignoreHalfDef) {
    rawDamage = attacker.atk + flatBonus + enrageBonus +
      (flanked ? 3 : 0) -
      Math.floor((defender.def + defTerrain.def + (supported ? 1 : 0)) / 2);
  }
  let damage = Math.max(1, Math.round(rawDamage * dmgMult));
  if (defender.seasoned) {
    damage += 4;
    notes.push("SEASONED +4 combo");
  }
  if (attacker.side === "hero" && state.fireRound === state.round) {
    damage += 2;
    notes.push("ON FIRE +2 DMG");
  }
  if (defTerrain.def > 0) notes.push(defTerrain.name + " +" + defTerrain.def + " DEF");
  if (flatBonus > 0) notes.push("Charge +" + flatBonus + " DMG");
  if (defender.shield > 0) {
    notes.push("Sourdough shield absorbs " + defender.shield);
  }

  let hit = attacker.hit - defTerrain.evade + (flanked ? 10 : 0);
  if (defTerrain.conveyor) notes.push("On conveyor: shifts east");
  if (defTerrain.evade > 0) notes.push(defTerrain.name + " +" + defTerrain.evade + " evade");
  if (atkTerrain.highGround && attacker.maxRange > 1) {
    hit += 10;
    notes.push("Prep counter +10 hit, +1 range");
  }
  if (atkTerrain.obscures) {
    hit -= 10;
    notes.push("Flour cloud in the eyes: -10 hit");
  }
  if (attacker.blindedTurns > 0) {
    hit -= 35;
    notes.push("BLINDED: -35 hit");
  }
  if (options.ability) {
    hit = 92 - Math.floor(defTerrain.evade / 2) -
      (attacker.blindedTurns > 0 ? 35 : 0);
  }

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
    lethal: damage * strikes >= defender.hp + (defender.shield || 0),
    notes,
    defTerrainName: defTerrain.name,
    flanked, supported, enraged,
  };
}

// Full forecast including the counterattack, priced before committing.
export function forecast(state, attacker, defender, fromX, fromY, opts) {
  const options = opts || {};
  const attack = strikeForecast(state, attacker, defender, fromX, fromY, options);
  let counter = null;
  const defenderSurvives =
    attack.damage * attack.strikes < defender.hp + (defender.shield || 0);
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
    // A freezer phantom's beam chills; the grease fire sets simmering.
    if (attacker.cls === "phantom" && defender.alive) {
      defender.chilledTurns = Math.max(defender.chilledTurns, 2);
      events.push({ unit: defender, amount: 0, label: "CHILLED" });
      pushLog(state, defender.name + " is CHILLED by the brain-freeze beam.", "bad");
    }
    if (attacker.cls === "pepperimp" && defender.alive) {
      defender.blindedTurns = Math.max(defender.blindedTurns, 1);
      events.push({ unit: defender, amount: 0, label: "PEPPERED!" });
      pushLog(state, defender.name + " sneezes — pepper-blind (-35 hit)!", "bad");
    }
    if (attacker.cls === "greasefire" && defender.alive) {
      defender.burnTurns = Math.max(defender.burnTurns, 1);
      events.push({ unit: defender, amount: 0, label: "SIMMERING" });
      pushLog(state, defender.name + " is set simmering by the flashover.", "bad");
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
  if (id === "service" || id === "espresso" || id === "shield") return "ally";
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
  } else if (id === "saucesplash" || id === "wasabi" || id === "smokering" || id === "hotoil") {
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (inBoard(tx + dx, ty + dy)) tiles.push({ x: tx + dx, y: ty + dy });
    }
  } else if (id === "service" || id === "espresso" || id === "shield") {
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
  if (id === "saucesplash" || id === "wasabi" || id === "smokering" || id === "hotoil") return dist >= 1 && dist <= 2;
  if (id === "service") {
    const target = unitAt(state, tx, ty);
    return !!target && target.side === unit.side && dist <= 2 &&
      target.hp < target.maxHp;
  }
  if (id === "espresso" || id === "shield") {
    const target = unitAt(state, tx, ty);
    return !!target && target.side === unit.side && dist <= 2;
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
  if (dest && dest.explosive) {
    pushLog(state, foe.name + " is shoved into an oil barrel!", "good");
    explodeBarrel(state, nx, ny, events);
    checkEnd(state);
  } else if (dest && dest.passable && !unitAt(state, nx, ny)) {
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
    for (const tile of abilityArea(state, unit, unit.x, unit.y)) {
      explodeBarrel(state, tile.x, tile.y, events);
    }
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
  } else if (ability.id === "sugarstorm" || ability.id === "saucesplash" ||
      ability.id === "wasabi" || ability.id === "smokering" ||
      ability.id === "hotoil") {
    const isSauce = ability.id === "saucesplash";
    const isWasabi = ability.id === "wasabi";
    const isSmoke = ability.id === "smokering";
    const isOil = ability.id === "hotoil";
    pushLog(state, unit.name + (isSauce ? " splashes sauce everywhere!"
      : isWasabi ? " bursts a wasabi bomb!"
      : isSmoke ? " rolls a smoke ring off the smoker!"
      : isOil ? " arcs hot oil over the line!" : " calls a Sugar Storm!"), "good");
    const area = abilityArea(state, unit, tx, ty);
    for (const foe of foesIn(area)) {
      const fc = strikeForecast(state, unit, foe, unit.x, unit.y, {
        dmgMult: isSauce ? 1 : isOil ? 0.8 : 0.6, single: true, ability: true,
        ignoreHalfDef: isSauce,
      });
      const before = foe.hp + foe.shield;
      resolveStrikes(state, unit, foe, fc, events,
        isSauce ? "sauces" : isWasabi ? "blinds"
        : isSmoke ? "smokes" : isOil ? "scalds" : "frosts");
      if (foe.alive && foe.hp + foe.shield < before) {
        if (isSauce) {
          foe.seasoned = true;
          foe.burnTurns = 2;
          events.push({ unit: foe, amount: 0, label: "SEASONED" });
          pushLog(state, foe.name + " is SEASONED and simmering (2 turns).", "good");
        } else if (isOil) {
          foe.burnTurns = Math.max(foe.burnTurns, 2);
          events.push({ unit: foe, amount: 0, label: "SIMMERING" });
          pushLog(state, foe.name + " is SIMMERING in hot oil (2 turns).", "good");
        } else if (isSmoke) {
          foe.blindedTurns = Math.max(foe.blindedTurns, 1);
          events.push({ unit: foe, amount: 0, label: "SMOKED" });
          pushLog(state, foe.name + " coughs in the smoke (-35 hit).", "good");
        } else if (isWasabi) {
          foe.blindedTurns = 2;
          events.push({ unit: foe, amount: 0, label: "BLINDED" });
          pushLog(state, foe.name + " is BLINDED — eyes streaming (-35 hit).", "good");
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
    if (isSmoke) {
      for (const tile of area) {
        const ch = state.terrain[tile.y][tile.x];
        if (ch === "." || ch === "s") state.terrain[tile.y][tile.x] = "p";
      }
      pushLog(state, "Smoke settles: flour-cloud cover (+25 evade) for whoever stands in it.", "info");
    }
    // Any oil barrel caught in the blast goes up with it.
    for (const tile of area) explodeBarrel(state, tile.x, tile.y, events);
  } else if (ability.id === "espresso") {
    const ally = unitAt(state, tx, ty);
    if (ally) {
      const healed = Math.min(6, ally.maxHp - ally.hp);
      ally.hp += healed;
      ally.chilledTurns = 0;
      ally.blindedTurns = 0;
      ally.hastedTurns = 2;
      events.push({ unit: ally, amount: healed, label: "HASTED!" });
      pushLog(state, unit.name + " slides a double espresso to " + ally.name +
        " (+" + healed + " HP, HASTED +4 SPD/+2 move).", "good");
    }
  } else if (ability.id === "shield") {
    const ally = unitAt(state, tx, ty);
    if (ally) {
      const healed = Math.min(4, ally.maxHp - ally.hp);
      ally.hp += healed;
      ally.shield = Math.max(ally.shield, 12);
      events.push({ unit: ally, amount: healed, label: "SHIELD 12" });
      pushLog(state, unit.name + " crusts " + ally.name +
        " in sourdough (shield 12, +" + healed + " HP).", "good");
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
