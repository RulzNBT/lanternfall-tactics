// shots.js — deterministic mid-battle scenes for screenshots (?shot=cover|ability|boss|victory).
// One job: pose the real game state so each screenshot shows a different strength.
import { log } from './state.js';

function place(s, name, x, y, hp) {
  const u = s.units.find(v => v.name === name && !v.dead) || s.units.filter(v => v.name === name)[0];
  if (!u) return null;
  u.x = x; u.y = y; u.px = x; u.py = y;
  if (hp !== undefined) u.hp = hp;
  return u;
}
function makeCurrent(s, unit) {
  const i = s.queue.indexOf(unit.id);
  if (i > 0) s.queue = s.queue.slice(i).concat(s.queue.slice(0, i));
  s.turnPos = 0;
}
function clearLog(s) { s.log = []; }

export function applyShot(s, name) {
  s.bannerT = 0; s.time = 1.35;
  if (name === 'cover') {
    // Mid-battle: Ivo the Archer is acting, forecast open on a Husk, move+attack overlays live.
    place(s, 'Bram', 4, 4, 24); place(s, 'Sella', 4, 3, 26); place(s, 'Ivo', 5, 5, 22);
    place(s, 'Mira', 3, 3, 20); place(s, 'Tomas', 4, 6, 21);
    const husks = s.units.filter(u => u.name === 'Husk');
    husks[0].x = 8; husks[0].y = 5; husks[0].px = 8; husks[0].py = 5; husks[0].hp = 7;
    husks[1].x = 7; husks[1].y = 3; husks[1].px = 7; husks[1].py = 3; husks[1].hp = 24;
    husks[2].x = 8; husks[2].y = 6; husks[2].px = 8; husks[2].py = 6;
    place(s, 'Shade', 7, 2, 18);
    const spitters = s.units.filter(u => u.name === 'Spitter');
    spitters[0].x = 9; spitters[0].y = 5; spitters[0].px = 9; spitters[0].py = 5;
    spitters[1].x = 10; spitters[1].y = 7; spitters[1].px = 10; spitters[1].py = 7;
    s.round = 3; s.kills = 1;
    makeCurrent(s, s.units.find(u => u.name === 'Ivo'));
    clearLog(s);
    log(s, 'Sella skewers the Husk for 9 — Charge bonus!', 'gold');
    log(s, 'Shade misses Bram — Pinewood cover (needed 76%).', 'dim');
    log(s, 'Tomas mends Bram for 14 HP.', 'good');
    log(s, 'Round 3 — Ivo to act. The bridge is ours to hold.');
    s.floaters.push({ x: 8, y: 5, text: '-9', color: '#fca5a5', t: 0.25, big: false });
    return { hover: { x: 8, y: 5 }, cursor: { x: 8, y: 5 } };
  }
  if (name === 'ability') {
    // Chapter 2: Mira targets a Fireball cross over a clustered guard at the fort.
    place(s, 'Bram', 4, 4, 27); place(s, 'Sella', 5, 3, 22); place(s, 'Ivo', 3, 6, 19);
    place(s, 'Mira', 5, 5, 20); place(s, 'Tomas', 4, 6, 24);
    place(s, 'Brute', 8, 4, 34);
    const husks = s.units.filter(u => u.name === 'Husk');
    husks[0].x = 8; husks[0].y = 3; husks[0].px = 8; husks[0].py = 3; husks[0].hp = 18;
    husks[1].x = 7; husks[1].y = 4; husks[1].px = 7; husks[1].py = 4; husks[1].hp = 24;
    husks[2].x = 9; husks[2].y = 7; husks[2].px = 9; husks[2].py = 7;
    place(s, 'Shade', 7, 6, 12);
    const spitters = s.units.filter(u => u.name === 'Spitter');
    spitters[0].x = 10; spitters[0].y = 1; spitters[0].px = 10; spitters[0].py = 1;
    spitters[1].x = 11; spitters[1].y = 6; spitters[1].px = 11; spitters[1].py = 6;
    s.round = 4; s.kills = 2;
    makeCurrent(s, s.units.find(u => u.name === 'Mira'));
    clearLog(s);
    log(s, 'Mira readies Fireball — the guard is clustered!', 'gold');
    log(s, 'Bram cleaves two Husks for 6 and 7.', 'good');
    log(s, 'Spitter misses Sella — High Hill evade (needed 76%).', 'dim');
    return { mode: 'ability', hover: { x: 8, y: 4 }, cursor: { x: 8, y: 4 } };
  }
  if (name === 'boss') {
    // Chapter 3: Bram faces the Ashlord, forecast open, counterattack priced in.
    const bram = place(s, 'Bram', 7, 4, 26); bram.level = 3; bram.atk += 2; bram.maxHp += 6; bram.hp = 30; place(s, 'Sella', 6, 3, 24); place(s, 'Ivo', 5, 6, 22);
    place(s, 'Mira', 5, 3, 17); place(s, 'Tomas', 6, 5, 24);
    place(s, 'The Ashlord', 8, 4, 41);
    const brutes = s.units.filter(u => u.name === 'Brute');
    brutes[0].x = 8; brutes[0].y = 2; brutes[0].px = 8; brutes[0].py = 2; brutes[0].hp = 31;
    brutes[1].x = 9; brutes[1].y = 6; brutes[1].px = 9; brutes[1].py = 6;
    const shades = s.units.filter(u => u.name === 'Shade');
    shades[0].x = 7; shades[0].y = 1; shades[0].px = 7; shades[0].py = 1;
    shades[1].x = 9; shades[1].y = 7; shades[1].px = 9; shades[1].py = 7; shades[1].hp = 9;
    place(s, 'Spitter', 11, 4, 18); place(s, 'Husk', 6, 7, 15);
    s.round = 5; s.kills = 3;
    makeCurrent(s, s.units.find(u => u.name === 'Bram'));
    clearLog(s);
    log(s, 'The Ashlord burns Tomas for 3 on ember ground.', 'bad');
    log(s, 'Ivo crits the Shade for 16!', 'gold');
    log(s, 'Bram steps up. The forecast says: survivable.', 'good');
    s.floaters.push({ x: 9, y: 7, text: '-16', color: '#fbbf24', t: 0.3, big: true });
    return { hover: { x: 8, y: 4 }, cursor: { x: 8, y: 4 } };
  }
  if (name === 'victory') {
    place(s, 'Bram', 7, 4, 19); place(s, 'Sella', 8, 3, 22); place(s, 'Ivo', 6, 5, 22);
    place(s, 'Mira', 6, 3, 14); place(s, 'Tomas', 7, 6, 24);
    for (const u of s.units) if (u.side === 'enemy') { u.dead = true; u.hp = 0; }
    s.round = 6; s.kills = 6;
    s.result = 'victory';
    s.resultText = 'The meadow is quiet. Every hero gained a level — on to the Lantern Fort.';
    clearLog(s);
    log(s, 'The last Husk falls. Chapter clear!', 'gold');
    log(s, 'All surviving heroes level up: +3 HP, +1 ATK.', 'good');
    return {};
  }
  return {};
}
