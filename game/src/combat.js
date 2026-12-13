// combat.js — forecasts, strikes, counterattacks, abilities, end-of-turn effects.
// One job: resolving violence, with every modifier named so the forecast can show it.
import { CLASSES } from './config.js';
import { terrainAt, unitAt, log, rng, dist, inBounds } from './state.js';
import { sfx } from './audio.js';

export function forecast(s, attacker, defender, fromX = attacker.x, fromY = attacker.y) {
  const dt = terrainAt(s, defender.x, defender.y);
  const at = terrainAt(s, fromX, fromY);
  const mods = [];
  let dmg = Math.max(1, attacker.atk - defender.def - dt.def);
  if (dt.def) mods.push(`${dt.name} +${dt.def} DEF`);
  let hit = attacker.hit - dt.evade;
  if (dt.evade) mods.push(`${dt.name} +${dt.evade} evade`);
  if (at.high) { hit += 10; mods.push('High ground +10 hit'); }
  if (attacker.cls === 'lancer' && attacker.movedTiles >= 3) { dmg += 3; mods.push('Charge +3 DMG'); }
  hit = Math.max(5, Math.min(100, hit));
  const strikes = attacker.spd >= defender.spd + 4 ? 2 : 1;
  if (strikes === 2) mods.push('Speed +4: strikes twice');
  return { dmg, hit, crit: attacker.crit, strikes, mods };
}

export function addFloater(s, x, y, text, color, big = false) {
  s.floaters.push({ x, y, text, color, t: 0, big });
}

function dealDamage(s, target, amount, label) {
  target.hp -= amount; target.flash = 0.35; s.shake = Math.max(s.shake, 0.18);
  addFloater(s, target.x, target.y, `-${amount}`, '#fca5a5', amount >= 12);
  if (target.hp <= 0 && !target.dead) {
    target.hp = 0; target.dead = true;
    addFloater(s, target.x, target.y, 'FALLEN', '#fbbf24', true);
    log(s, `${target.name} (${CLASSES[target.cls].label}) has fallen!`, target.side === 'enemy' ? 'good' : 'bad');
    if (target.side === 'enemy') s.kills++;
    sfx('fall');
  } else log(s, label);
}

export function strike(s, attacker, defender, scale = 1, label = '') {
  const f = forecast(s, attacker, defender);
  const roll = rng(s) * 100;
  if (roll > f.hit) {
    const dt = terrainAt(s, defender.x, defender.y);
    const why = dt.evade ? `${dt.name} cover` : 'a sidestep';
    addFloater(s, defender.x, defender.y, 'MISS', '#9db2d8');
    log(s, `${attacker.name} misses ${defender.name} — ${why} (needed ${f.hit}%).`, 'dim');
    sfx('miss'); return false;
  }
  const crit = rng(s) * 100 < f.crit;
  const dmg = Math.max(1, Math.round(f.dmg * scale * (crit ? 2 : 1)));
  if (crit) addFloater(s, defender.x, defender.y - 0.4, 'CRITICAL!', '#fbbf24', true);
  sfx(crit ? 'crit' : 'hit');
  dealDamage(s, defender, dmg, `${label || attacker.name} hits ${defender.name} for ${dmg}${crit ? ' (crit)' : ''}.`);
  return true;
}

/** Full attack exchange: strike(s), counterattack if able, follow-up strike. */
export function resolveAttack(s, attacker, defender) {
  const f = forecast(s, attacker, defender);
  strike(s, attacker, defender);
  if (!defender.dead && canCounter(s, defender, attacker)) {
    log(s, `${defender.name} counterattacks!`, 'dim');
    strike(s, defender, attacker);
  }
  if (f.strikes === 2 && !attacker.dead && !defender.dead) strike(s, attacker, defender);
}
export function canCounter(s, defender, attacker) {
  const [lo, hi] = defender.range;
  const d = dist(defender, attacker);
  return d >= lo && d <= hi + (hi > 1 && terrainAt(s, defender.x, defender.y).high ? 1 : 0);
}

/** Ability targeting shapes, shared by input, AI and the overlay renderer. */
export function abilityTiles(s, unit, tx, ty) {
  const tiles = [];
  const push = (x, y) => { if (inBounds(x, y)) tiles.push({ x, y }); };
  if (unit.cls === 'vanguard') { for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) push(unit.x + dx, unit.y + dy); }
  else if (unit.cls === 'lancer') { const dx = Math.sign(tx - unit.x), dy = Math.sign(ty - unit.y);
    if (Math.abs(tx - unit.x) >= Math.abs(ty - unit.y)) { push(unit.x + dx, unit.y); push(unit.x + dx * 2, unit.y); }
    else { push(unit.x, unit.y + dy); push(unit.x, unit.y + dy * 2); } }
  else if (unit.cls === 'archer') { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) push(tx + dx, ty + dy); }
  else if (unit.cls === 'pyre' || unit.cls === 'ashlord') { push(tx, ty); for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) push(tx + dx, ty + dy); }
  else push(tx, ty);
  return tiles;
}

export function useAbility(s, unit, tx, ty) {
  const ab = CLASSES[unit.cls].ability;
  unit.cd = ab.cd;
  log(s, `${unit.name} uses ${ab.name}!`, 'gold');
  if (unit.cls === 'warden') {
    const ally = unitAt(s, tx, ty);
    if (ally) { const healed = Math.min(14, ally.maxHp - ally.hp); ally.hp += healed; ally.burn = 0;
      addFloater(s, ally.x, ally.y, `+${healed}`, '#4ade80', true);
      log(s, `${unit.name} mends ${ally.name} for ${healed} HP.`, 'good'); sfx('heal'); }
    return;
  }
  const scale = unit.cls === 'vanguard' ? 0.7 : unit.cls === 'archer' ? 0.6 : unit.cls === 'lancer' ? 1.1 : 0.85;
  for (const t of abilityTiles(s, unit, tx, ty)) {
    const target = unitAt(s, t.x, t.y);
    if (unit.cls === 'pyre' && s.grid[t.y][t.x] === '.') s.grid[t.y][t.x] = 'e';
    if (target && target.side !== unit.side && !target.dead) {
      if (unit.cls === 'pyre' || unit.cls === 'ashlord') target.burn = 2;
      strike(s, unit, target, scale, `${ab.name}`);
    }
  }
  sfx('ability');
}

/** Burn, fort healing, cooldowns — applied when a unit's turn begins. */
export function startOfTurn(s, unit) {
  if (unit.cd > 0) unit.cd--;
  const t = terrainAt(s, unit.x, unit.y);
  if (t.fort && unit.hp < unit.maxHp) {
    const healed = Math.min(4, unit.maxHp - unit.hp); unit.hp += healed;
    addFloater(s, unit.x, unit.y, `+${healed}`, '#4ade80');
    log(s, `${unit.name} recovers ${healed} HP at the Lantern Fort.`, 'good');
  }
  if ((t.ember || unit.burn > 0) && !unit.dead) {
    if (unit.burn > 0) unit.burn--;
    dealDamage(s, unit, 3, `${unit.name} burns for 3 on the ember ground.`);
  }
  unit.movedTiles = 0;
}
