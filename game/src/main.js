// main.js — game loop, turn flow, input. One job: wire state, combat, AI and rendering together.
import { BOARD_X, BOARD_Y, TILE, COLS, ROWS, CLASSES } from './config.js';
import { createChapter, currentUnit, moveRange, pathTo, attackTilesFrom, canHitFrom,
  unitAt, alive, log, rebuildQueue, terrainAt } from './state.js';
import { resolveAttack, useAbility, abilityTiles, startOfTurn } from './combat.js';
import { planEnemyTurn } from './ai.js';
import { render, getButtons, RESULT_BUTTON } from './render.js';
import { sfx, toggleMute, isMuted, startMusic } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const shotChapter = { cover: 0, ability: 1, boss: 2, victory: 0 }[shotName] ?? 0;

let s = createChapter(shotChapter);
let mode = 'move';           // move -> action | ability targeting
let hover = null;
let enemyTimer = null;
let levels = {};

if (shotName) {
  const pose = applyShot(s, shotName);
  if (pose.mode) mode = pose.mode;
  if (pose.hover) hover = pose.hover;
  if (pose.cursor) s.cursor = pose.cursor;
}

function computeView() {
  const u = currentUnit(s);
  const view = { focusUnit: u };
  if (!u || u.side !== 'player' || s.result) return view;
  if (mode === 'ability' && hover) view.abilityTiles = abilityTiles(s, u, hover.x, hover.y);
  if (mode === 'move') {
    view.moveTiles = moveRange(s, u);
    if (hover && view.moveTiles.has(hover.x + ',' + hover.y))
      view.path = pathTo(view.moveTiles, hover.x, hover.y);
  }
  view.attackTiles = attackTilesFrom(s, u, u.x, u.y);
  if (hover) {
    const target = unitAt(s, hover.x, hover.y);
    if (target && target.side === 'enemy' && canHitFrom(s, u, u.x, u.y, target))
      view.forecastTarget = target;
  }
  return view;
}

function checkResult() {
  if (s.result) return true;
  const heroes = alive(s, 'player'), foes = alive(s, 'enemy');
  const bossDead = s.kind === 'boss' && !foes.some(u => u.cls === 'ashlord');
  const seized = s.kind === 'seize' && heroes.some(u => terrainAt(s, u.x, u.y).fort);
  if (!heroes.length) {
    s.result = 'defeat'; s.resultText = 'The ash takes the field. Reposition, use cover, and try again.';
    sfx('defeat'); return true;
  }
  if (!foes.length || bossDead || seized) {
    s.result = s.chapter === 2 ? 'campaign' : 'victory';
    s.resultText = seized ? 'A hero stands on the Lantern Fort — the light holds!'
      : bossDead ? 'The Crown of Cinders shatters. Dawn returns to the valley.'
      : 'Every ash creature is defeated. The way onward is open.';
    for (const h of heroes) levels[h.name] = (levels[h.name] || 1) + 1;
    log(s, 'Victory! Surviving heroes level up.', 'gold');
    sfx('victory'); return true;
  }
  return false;
}

function endTurn() {
  if (checkResult()) return;
  s.turnPos++; s.movedFrom = null; mode = 'move'; hover = null;
  let u = currentUnit(s);
  if (!u) {
    s.round++; rebuildQueue(s);
    log(s, `— Round ${s.round} —`, 'gold'); sfx('turn');
    u = currentUnit(s);
  }
  if (!u) return;
  startOfTurn(s, u);
  if (checkResult()) return;
  s.cursor = { x: u.x, y: u.y };
  if (u.side === 'enemy' && !shotName) {
    enemyTimer = setTimeout(() => runEnemyTurn(u), 720);
  } else if (u.side === 'player') {
    log(s, `${u.name}'s turn (${CLASSES[u.cls].label}). Blue = move, red ring = strike.`);
  }
}

function runEnemyTurn(u) {
  if (s.result || u.dead) { endTurn(); return; }
  const plan = planEnemyTurn(s, u);
  u.movedTiles = Math.abs(plan.x - u.x) + Math.abs(plan.y - u.y);
  u.x = plan.x; u.y = plan.y; sfx('move');
  setTimeout(() => {
    if (plan.target && !plan.target.dead && canHitFrom(s, u, u.x, u.y, plan.target)) {
      log(s, `${u.name} attacks ${plan.target.name}!`, 'bad');
      resolveAttack(s, u, plan.target);
    } else log(s, `${u.name} advances through the ash.`, 'dim');
    setTimeout(endTurn, 620);
  }, 460);
}

function playerMoveTo(x, y) {
  const u = currentUnit(s);
  const range = moveRange(s, u);
  const tile = range.get(x + ',' + y);
  if (!tile) return false;
  s.movedFrom = { x: u.x, y: u.y };
  u.movedTiles = pathTo(range, x, y).length - 1;
  u.x = x; u.y = y; mode = 'action'; sfx('move');
  log(s, `${u.name} moves to ${terrainAt(s, x, y).name}. Strike, use ${CLASSES[u.cls].ability.name}, or Wait.`);
  if (checkResult()) return true;   // seizing the fort ends it at once
  return true;
}

function handleTileClick(x, y) {
  const u = currentUnit(s);
  if (!u || u.side !== 'player' || s.result) return;
  s.cursor = { x, y };
  const target = unitAt(s, x, y);
  if (mode === 'ability') {
    const ab = CLASSES[u.cls].ability;
    const inRange = u.cls === 'vanguard' || u.cls === 'lancer'
      || (Math.abs(x - u.x) + Math.abs(y - u.y) >= 1 && Math.abs(x - u.x) + Math.abs(y - u.y) <= 3);
    if (inRange) { useAbility(s, u, x, y); mode = 'move'; setTimeout(endTurn, 520); }
    else log(s, `${ab.name} cannot reach there.`, 'dim');
    return;
  }
  if (target && target.side === 'enemy' && canHitFrom(s, u, u.x, u.y, target)) {
    resolveAttack(s, u, target);
    setTimeout(endTurn, 620);
    return;
  }
  if (mode === 'move' && playerMoveTo(x, y)) return;
  if (target) sfx('select');
}

function handleButton(id) {
  const u = currentUnit(s);
  if (id === 'mute') { s.muted = toggleMute(); return; }
  if (id === 'restart') { const ch = s.chapter; s = createChapter(ch, levels); mode = 'move'; hover = null; return; }
  if (!u || u.side !== 'player' || s.result) return;
  if (id === 'ability' && u.cd === 0) {
    if (u.cls === 'vanguard') { useAbility(s, u, u.x, u.y); setTimeout(endTurn, 520); }
    else { mode = mode === 'ability' ? (s.movedFrom ? 'action' : 'move') : 'ability';
      log(s, `Target ${CLASSES[u.cls].ability.name}: ${CLASSES[u.cls].ability.desc}`, 'gold'); sfx('select'); }
  }
  if (id === 'wait') { log(s, `${u.name} waits, watching the ash.`); endTurn(); }
  if (id === 'undo' && s.movedFrom) {
    u.x = s.movedFrom.x; u.y = s.movedFrom.y; u.movedTiles = 0; s.movedFrom = null; mode = 'move'; sfx('select');
  }
}

function nextChapter() {
  if (s.result === 'campaign') { levels = {}; s = createChapter(0); }
  else if (s.result === 'victory') s = createChapter(s.chapter + 1, levels);
  else s = createChapter(s.chapter, levels);
  mode = 'move'; hover = null;
}

canvas.addEventListener('pointermove', e => {
  const r = canvas.getBoundingClientRect();
  const mx = (e.clientX - r.left) * 1280 / r.width, my = (e.clientY - r.top) * 720 / r.height;
  const tx = Math.floor((mx - BOARD_X) / TILE), ty = Math.floor((my - BOARD_Y) / TILE);
  hover = (tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS) ? { x: tx, y: ty } : null;
  if (hover) s.cursor = hover;
});
canvas.addEventListener('click', e => {
  startMusic();
  const r = canvas.getBoundingClientRect();
  const mx = (e.clientX - r.left) * 1280 / r.width, my = (e.clientY - r.top) * 720 / r.height;
  if (s.result && mx >= RESULT_BUTTON.x && mx <= RESULT_BUTTON.x + RESULT_BUTTON.w
      && my >= RESULT_BUTTON.y && my <= RESULT_BUTTON.y + RESULT_BUTTON.h) { nextChapter(); return; }
  for (const b of getButtons(s))
    if (b.enabled && mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) { handleButton(b.id); return; }
  const tx = Math.floor((mx - BOARD_X) / TILE), ty = Math.floor((my - BOARD_Y) / TILE);
  if (tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS) { hover = { x: tx, y: ty }; handleTileClick(tx, ty); }
});
window.addEventListener('keydown', e => {
  startMusic();
  const k = e.key.toLowerCase();
  if (['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k)) e.preventDefault();
  if (k === 'arrowup' || k === 'w') s.cursor.y = Math.max(0, s.cursor.y - 1);
  else if (k === 'arrowdown' || k === 's') s.cursor.y = Math.min(ROWS - 1, s.cursor.y + 1);
  else if (k === 'arrowleft' || k === 'a') s.cursor.x = Math.max(0, s.cursor.x - 1);
  else if (k === 'arrowright' || k === 'd') s.cursor.x = Math.min(COLS - 1, s.cursor.x + 1);
  else if (k === 'enter') { hover = { ...s.cursor }; handleTileClick(s.cursor.x, s.cursor.y); return; }
  else if (k === ' ') { handleButton('wait'); return; }
  else if (k === 'q') { handleButton('ability'); return; }
  else if (k === 'escape') { mode = s.movedFrom ? 'action' : 'move'; return; }
  else if (k === 'm') { handleButton('mute'); return; }
  else if (k === 'tab') {
    e.preventDefault();
    const heroes = alive(s, 'player');
    const i = heroes.findIndex(h => h.x === s.cursor.x && h.y === s.cursor.y);
    const nxt = heroes[(i + 1) % heroes.length];
    if (nxt) s.cursor = { x: nxt.x, y: nxt.y };
  } else return;
  hover = { ...s.cursor };
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!shotName) {
    s.time += dt;
    if (s.bannerT > 0) s.bannerT -= dt;
    if (s.shake > 0) s.shake = Math.max(0, s.shake - dt);
    for (const u of s.units) {
      u.px += (u.x - u.px) * Math.min(1, dt * 9);
      u.py += (u.y - u.py) * Math.min(1, dt * 9);
      if (u.flash > 0) u.flash -= dt;
    }
    for (const f of s.floaters) f.t += dt;
    s.floaters = s.floaters.filter(f => f.t < 1.4);
  }
  s.muted = isMuted();
  render(ctx, s, computeView());
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
