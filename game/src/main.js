// ORDER UP! — Kitchen Brigade Tactics entry point. Input (mouse +
// keyboard), the turn flow, movement/strike animation, enemy turns,
// service progression and the deterministic screenshot poses.

import {
  TILE, BOARD_X, BOARD_Y, COLS, ROWS, classOf, tileKey, manhattan, inBoard,
} from "./config.js";
import {
  createGame, currentUnit, unitById, unitAt, reachableTiles, pathTo,
  attackTiles, canHitFrom, startOfTurn, checkEnd, pushLog, buildQueue,
  terrainAt, spawnReinforcements, endOfTurnTiles,
} from "./state.js";
import { CHAPTERS } from "./maps.js";
import {
  forecast, resolveAttack, resolveAbility, abilityArea, abilityTargetLegal,
  abilityTargetKind, chargeBonus,
} from "./combat.js";
import { chooseAction } from "./ai.js";
import { draw, layoutButtons } from "./render.js";
import { sfx, toggleMute, isMuted, unlockAudio } from "./audio.js";
import { poseShot } from "./shots.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const params = new URLSearchParams(location.search);
const shotName = params.get("shot");

let state;
let carry = {}; // heroId -> {hp, atk, level} level-up bonuses
let chapterStartCarry = {};
let flowToken = 0;

const ui = {
  time: 1000,
  frozen: false,
  phase: "player", // player | enemy | anim | over
  cursor: { x: 0, y: 0 },
  hoverTile: null,
  inspectUnit: null,
  abilityMode: false,
  reachable: null,
  attackTiles: [],
  hittable: [],
  abilityTiles: [],
  pathPreview: [],
  forecastInfo: null,
  floaters: [],
  effects: [],
  unitAnim: {},
  banner: null,
  overlay: null,
  overlayButton: null,
  buttons: [],
  undoSnapshot: null,
  muted: false,
};

function later(ms, fn) {
  const token = flowToken;
  setTimeout(() => { if (token === flowToken) fn(); }, ms);
}

function addFloaters(events) {
  for (const event of events) {
    const color = event.crit ? "#ffd66e"
      : event.label === "MISS" ? "#cfd8dc"
      : event.label === "86'D!" ? "#d93a2b"
      : event.amount > 0 ? "#2e7d32" : "#33241a";
    ui.floaters.push({
      x: event.unit.x, y: event.unit.y, label: event.label,
      color, crit: !!event.crit, t: 0,
    });
    if (event.crit) sfx.crit();
    else if (event.label === "MISS") sfx.miss();
    else if (event.label === "86'D!") sfx.fall();
    else if (event.amount > 0) sfx.heal();
    else if (event.amount < 0) sfx.hit();
  }
}

// Combat effects: every strike and ability leaves a visible trace —
// piping and sauce arc, cleavers slash, abilities splash or serve.
function spawnStrikeEffect(attacker, defender) {
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  const ranged = dist > 1 || ["patissier", "chili", "phantom", "pepperimp"].includes(attacker.cls);
  if (ranged) {
    ui.effects.push({
      kind: ["saucier", "chili", "expediter", "greasefire", "frycook", "pitmaster"].includes(attacker.cls)
        ? "saucearc" : attacker.cls === "phantom" ? "frostbeam" : "frosting",
      fromX: attacker.x, fromY: attacker.y, x: defender.x, y: defender.y, t: 0,
    });
  } else {
    ui.effects.push({
      kind: "slash", x: defender.x, y: defender.y, t: 0,
      flip: attacker.side === "enemy",
      color: attacker.cls === "critic" ? "#f5b041" : "#ffffff",
    });
  }
  ui.unitAnim[defender.uid] = { x: defender.x, y: defender.y, flash: 1 };
}

function spawnAbilityEffect(unit, tx, ty) {
  const id = classOf(unit).ability.id;
  const tiles = abilityArea(state, unit, tx, ty);
  if (id === "saucesplash") {
    ui.effects.push({ kind: "saucesplash", fromX: unit.x, fromY: unit.y, x: tx, y: ty, tiles, t: 0 });
  } else if (id === "sugarstorm") {
    ui.effects.push({ kind: "sugarstorm", x: tx, y: ty, tiles, t: 0 });
  } else if (id === "panslam") {
    ui.effects.push({ kind: "panslam", x: unit.x, y: unit.y, t: 0 });
  } else if (id === "kebab") {
    ui.effects.push({ kind: "kebab", fromX: unit.x, fromY: unit.y, x: tx, y: ty, t: 0 });
  } else if (id === "service" || id === "espresso") {
    ui.effects.push({ kind: "heal", x: tx, y: ty, t: 0 });
  } else if (id === "wasabi") {
    ui.effects.push({ kind: "wasabi", fromX: unit.x, fromY: unit.y, x: tx, y: ty, tiles, t: 0 });
  } else if (id === "shield") {
    ui.effects.push({ kind: "shield", x: tx, y: ty, t: 0 });
  } else if (id === "smokering") {
    ui.effects.push({ kind: "sugarstorm", x: tx, y: ty, tiles, t: 0 });
  } else if (id === "hotoil") {
    ui.effects.push({ kind: "saucesplash", fromX: unit.x, fromY: unit.y, x: tx, y: ty, tiles, t: 0 });
  }
}

// Best tile to strike `foe` from: reachable, in weapon range, preferring
// cover then the shortest walk. Null when the foe cannot be struck at all.
function bestStrikeTile(unit, foe) {
  if (canHitFrom(state, unit, unit.x, unit.y, foe)) {
    return { x: unit.x, y: unit.y, cost: 0 };
  }
  if (unit.hasMoved || !ui.reachable) return null;
  let best = null;
  for (const tile of ui.reachable.values()) {
    if (tile.occupied) continue;
    if (!canHitFrom(state, unit, tile.x, tile.y, foe)) continue;
    const terrain = terrainAt(state, tile.x, tile.y);
    const score = terrain.def * 3 + terrain.evade * 0.1 - tile.cost;
    if (!best || score > best.score) best = { x: tile.x, y: tile.y, cost: tile.cost, score };
  }
  return best;
}

function refreshDerived() {
  const unit = currentUnit(state);
  ui.reachable = null;
  ui.attackTiles = [];
  ui.hittable = [];
  ui.abilityTiles = [];
  ui.abilityInfo = null;
  ui.pathPreview = [];
  ui.forecastInfo = null;
  ui.inspectUnit = null;
  if (ui.hoverTile) {
    ui.inspectUnit = unitAt(state, ui.hoverTile.x, ui.hoverTile.y);
  }
  if (!unit || state.over) {
    ui.buttons = layoutButtons(state, ui);
    return;
  }
  if (unit.side === "hero" && ui.phase === "player") {
    if (!unit.hasMoved) ui.reachable = reachableTiles(state, unit);
    ui.attackTiles = attackTiles(state, unit, unit.x, unit.y);
    ui.hittable = state.units.filter((u) => u.alive && u.side === "enemy" &&
      bestStrikeTile(unit, u));
    if (ui.abilityMode && ui.hoverTile) {
      ui.abilityTiles = abilityArea(state, unit, ui.hoverTile.x, ui.hoverTile.y);
      const caught = ui.abilityTiles
        .map((t) => unitAt(state, t.x, t.y))
        .filter((u) => u && u.side !== unit.side);
      const hoverUnit = unitAt(state, ui.hoverTile.x, ui.hoverTile.y);
      ui.abilityInfo = {
        unit,
        ability: classOf(unit).ability,
        caught,
        caughtAlly: hoverUnit && hoverUnit.side === unit.side ? hoverUnit : null,
        legal: abilityTargetLegal(state, unit, ui.hoverTile.x, ui.hoverTile.y),
      };
    }
    if (ui.hoverTile && !ui.abilityMode) {
      const foe = unitAt(state, ui.hoverTile.x, ui.hoverTile.y);
      if (foe && foe.side === "enemy") {
        const tile = bestStrikeTile(unit, foe);
        if (tile) {
          const moved = tile.x !== unit.x || tile.y !== unit.y;
          const path = moved && ui.reachable
            ? pathTo(ui.reachable, tile.x, tile.y) : [];
          const charge = unit.cls === "grillcook" &&
            Math.max(unit.movedTiles, path.length - 1) >= 3 ? 4 : chargeBonus(unit);
          ui.forecastInfo = {
            attacker: unit, defender: foe,
            fc: forecast(state, unit, foe, tile.x, tile.y,
              { flatBonus: charge }),
            moveNote: moved ? "Move + strike: " + unit.name + " advances into range first." : null,
          };
          if (moved && ui.reachable) {
            ui.pathPreview = pathTo(ui.reachable, tile.x, tile.y);
          }
        }
      } else if (ui.reachable && ui.reachable.has(tileKey(ui.hoverTile.x, ui.hoverTile.y)) &&
          !ui.reachable.get(tileKey(ui.hoverTile.x, ui.hoverTile.y)).occupied) {
        ui.pathPreview = pathTo(ui.reachable, ui.hoverTile.x, ui.hoverTile.y);
      }
    }
  }
  ui.buttons = layoutButtons(state, ui);
}

function animateMove(unit, path, done) {
  if (!path || path.length < 2) { done(); return; }
  ui.phase = "anim";
  const started = performance.now();
  const perTile = 95;
  const total = (path.length - 1) * perTile;
  const token = flowToken;
  function step(now) {
    if (token !== flowToken) return;
    const elapsed = now - started;
    const progress = Math.max(0, Math.min(1, elapsed / total));
    const segment = Math.min(path.length - 2, Math.floor(progress * (path.length - 1)));
    const local = progress * (path.length - 1) - segment;
    const a = path[segment], b = path[segment + 1];
    ui.unitAnim[unit.uid] = {
      x: a.x + (b.x - a.x) * local,
      y: a.y + (b.y - a.y) * local,
      flash: 0,
    };
    if (progress < 1) requestAnimationFrame(step);
    else {
      delete ui.unitAnim[unit.uid];
      done();
    }
  }
  requestAnimationFrame(step);
}

function moveUnitTo(unit, tile, done) {
  const reachable = reachableTiles(state, unit);
  const path = pathTo(reachable, tile.x, tile.y);
  unit.movedTiles = Math.max(0, path.length - 1);
  sfx.move();
  animateMove(unit, path, () => {
    unit.x = tile.x;
    unit.y = tile.y;
    unit.hasMoved = true;
    done();
  });
}

function showOverlay() {
  ui.phase = "over";
  if (state.over === "defeat") {
    sfx.defeat();
    ui.overlay = {
      kind: "defeat", title: "Kitchen Closed",
      message: "Your brigade has fallen. The Critic sharpens a one-star review — try the service again, Chef.",
      buttonLabel: "Retry Service",
    };
  } else if (state.chapterIndex >= CHAPTERS.length - 1) {
    sfx.victory();
    ui.overlay = {
      kind: "victory", title: "Campaign Complete!",
      message: state.chapter.winText + " " + CHAPTERS.length + " services, three acts, one legendary kitchen.",
      buttonLabel: "Play Again",
    };
  } else {
    sfx.victory();
    ui.overlay = {
      kind: "victory", title: "Service Clear!",
      message: state.chapter.winText + " Surviving chefs level up: +2 HP, +1 ATK every second service.",
      buttonLabel: "Next Service →",
    };
  }
}

function endTurn() {
  const unit = currentUnit(state);
  if (unit && unit.alive) addFloaters(endOfTurnTiles(state, unit));
  if (unit && unit.side === "hero") {
    const win = state.chapter.win;
    if (win.kind === "seize" && unit.x === win.x && unit.y === win.y) {
      unit.seized = true;
      pushLog(state, unit.name + " seizes the Serving Pass!", "good");
    }
  }
  ui.abilityMode = false;
  ui.undoSnapshot = null;
  checkEnd(state);
  if (state.over) { showOverlay(); return; }
  state.queue.shift();
  beginTurn();
}

function beginTurn() {
  let unit = currentUnit(state);
  if (!unit) {
    state.round += 1;
    pushLog(state, "— Round " + state.round + " —", "info");
    addFloaters(spawnReinforcements(state));
    checkEnd(state);
    if (state.over) { showOverlay(); return; }
    state.queue = buildQueue(state);
    unit = currentUnit(state);
  }
  if (!unit || state.over) { if (state.over) showOverlay(); return; }
  const events = startOfTurn(state, unit);
  addFloaters(events);
  if (state.over) { showOverlay(); return; }
  if (!unit.alive) { state.queue.shift(); beginTurn(); return; }
  ui.cursor = { x: unit.x, y: unit.y };
  if (unit.side === "hero") {
    ui.phase = "player";
    sfx.turn();
  } else {
    ui.phase = "enemy";
    later(620, () => enemyAct(unit));
  }
}

function enemyAct(unit) {
  if (!unit.alive || state.over) { endTurn(); return; }
  const action = chooseAction(state, unit);
  const finish = () => {
    const target = action.targetUid ? unitById(state, action.targetUid) : null;
    if (target && target.alive && canHitFrom(state, unit, unit.x, unit.y, target)) {
      later(260, () => {
        spawnStrikeEffect(unit, target);
        addFloaters(resolveAttack(state, unit, target, {}));
        later(640, endTurn);
      });
    } else {
      if (action.moveTo.x === unit.x && action.moveTo.y === unit.y) {
        pushLog(state, unit.name + " waits, watching.", "info");
      }
      later(380, endTurn);
    }
  };
  if (action.moveTo.x !== unit.x || action.moveTo.y !== unit.y) {
    moveUnitTo(unit, action.moveTo, finish);
  } else finish();
}

function heroStrike(foe) {
  const unit = currentUnit(state);
  const tile = bestStrikeTile(unit, foe);
  if (!tile) return;
  const strike = () => {
    ui.phase = "anim";
    spawnStrikeEffect(unit, foe);
    addFloaters(resolveAttack(state, unit, foe,
      { flatBonus: chargeBonus(unit) }));
    later(720, endTurn);
  };
  if (tile.x !== unit.x || tile.y !== unit.y) {
    ui.undoSnapshot = { x: unit.x, y: unit.y };
    moveUnitTo(unit, tile, strike);
  } else strike();
}

function heroAbilityAt(tx, ty) {
  const unit = currentUnit(state);
  if (!abilityTargetLegal(state, unit, tx, ty)) return false;
  ui.abilityMode = false;
  ui.phase = "anim";
  sfx.ability();
  spawnAbilityEffect(unit, tx, ty);
  addFloaters(resolveAbility(state, unit, tx, ty));
  later(780, endTurn);
  return true;
}

function startChapter(index, keepCarry) {
  flowToken += 1;
  if (!keepCarry) carry = {};
  chapterStartCarry = JSON.parse(JSON.stringify(carry));
  state = createGame(index, carry);
  ui.overlay = null;
  ui.abilityMode = false;
  ui.undoSnapshot = null;
  ui.floaters = [];
  ui.effects = [];
  ui.unitAnim = {};
  ui.hoverTile = null;
  ui.banner = { t: 0 };
  ui.phase = "player";
  const unit = currentUnit(state);
  if (unit) ui.cursor = { x: unit.x, y: unit.y };
  later(1500, () => beginTurn());
}

function nextChapter() {
  // Survivors level up; the fallen return without the bonus.
  for (const unit of state.units) {
    if (unit.side !== "hero") continue;
    const prev = carry[unit.heroId] || { hp: 0, atk: 0, level: 1 };
    carry[unit.heroId] = unit.alive
      ? { hp: prev.hp + 2,
          atk: prev.atk + (state.chapterIndex % 2 === 1 ? 1 : 0),
          level: prev.level + 1 }
      : prev;
  }
  startChapter(state.chapterIndex + 1, true);
}

function handleButton(id) {
  unlockAudio();
  const unit = currentUnit(state);
  if (id === "sound") {
    ui.muted = toggleMute();
    return;
  }
  if (id === "restart") {
    carry = JSON.parse(JSON.stringify(chapterStartCarry));
    startChapter(state.chapterIndex, true);
    return;
  }
  if (!unit || unit.side !== "hero" || ui.phase !== "player") return;
  if (id === "wait") {
    pushLog(state, unit.name + " waits.", "info");
    sfx.select();
    endTurn();
  } else if (id === "undo" && ui.undoSnapshot) {
    unit.x = ui.undoSnapshot.x;
    unit.y = ui.undoSnapshot.y;
    unit.hasMoved = false;
    unit.movedTiles = 0;
    ui.undoSnapshot = null;
    sfx.select();
  } else if (id === "ability" && unit.cooldown === 0) {
    ui.abilityMode = !ui.abilityMode;
    sfx.select();
    if (ui.abilityMode) {
      const ability = classOf(unit).ability;
      pushLog(state, ability.name + ": " + ability.text, "info");
      if (abilityTargetKind(unit) === "self") {
        ui.hoverTile = { x: unit.x, y: unit.y };
      }
    }
  }
}

function boardTileFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (canvas.width / rect.width);
  const py = (event.clientY - rect.top) * (canvas.height / rect.height);
  const tx = Math.floor((px - BOARD_X) / TILE);
  const ty = Math.floor((py - BOARD_Y) / TILE);
  return { px, py, tile: inBoard(tx, ty) ? { x: tx, y: ty } : null };
}

canvas.addEventListener("mousemove", (event) => {
  const { tile } = boardTileFromEvent(event);
  ui.hoverTile = tile;
  if (tile) ui.cursor = tile;
});

canvas.addEventListener("click", (event) => {
  unlockAudio();
  const { px, py, tile } = boardTileFromEvent(event);
  if (ui.overlay && ui.overlayButton) {
    const b = ui.overlayButton;
    if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
      if (state.over === "defeat") {
        carry = JSON.parse(JSON.stringify(chapterStartCarry));
        startChapter(state.chapterIndex, true);
      } else if (state.chapterIndex >= CHAPTERS.length - 1) {
        startChapter(0, false);
      } else nextChapter();
    }
    return;
  }
  for (const btn of ui.buttons) {
    if (btn.enabled && px >= btn.x && px <= btn.x + btn.w &&
        py >= btn.y && py <= btn.y + btn.h) {
      handleButton(btn.id);
      return;
    }
  }
  if (!tile || ui.phase !== "player" || state.over) return;
  const unit = currentUnit(state);
  if (!unit || unit.side !== "hero") return;
  ui.cursor = tile;
  if (ui.abilityMode) {
    if (abilityTargetKind(unit) === "self") heroAbilityAt(unit.x, unit.y);
    else heroAbilityAt(tile.x, tile.y);
    return;
  }
  const occupant = unitAt(state, tile.x, tile.y);
  if (occupant && occupant.side === "enemy") {
    heroStrike(occupant);
    return;
  }
  if (occupant) return; // cannot end a move on an ally
  if (!unit.hasMoved && ui.reachable &&
      ui.reachable.has(tileKey(tile.x, tile.y)) &&
      !(tile.x === unit.x && tile.y === unit.y)) {
    ui.undoSnapshot = { x: unit.x, y: unit.y };
    moveUnitTo(unit, tile, () => {
      ui.phase = "player";
      pushLog(state, unit.name + " moves. Strike, use an ability, or Wait.", "info");
    });
  }
});

window.addEventListener("keydown", (event) => {
  unlockAudio();
  const key = event.key.toLowerCase();
  if (key === "m") { ui.muted = toggleMute(); return; }
  if (ui.phase !== "player" || state.over) return;
  const unit = currentUnit(state);
  const moves = {
    arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
  };
  if (moves[key]) {
    const [dx, dy] = moves[key];
    ui.cursor = {
      x: Math.max(0, Math.min(COLS - 1, ui.cursor.x + dx)),
      y: Math.max(0, Math.min(ROWS - 1, ui.cursor.y + dy)),
    };
    ui.hoverTile = ui.cursor;
    event.preventDefault();
  } else if (key === "enter") {
    const rect = canvas.getBoundingClientRect();
    const cx = rect.left + (BOARD_X + ui.cursor.x * TILE + TILE / 2) *
      (rect.width / canvas.width);
    const cy = rect.top + (BOARD_Y + ui.cursor.y * TILE + TILE / 2) *
      (rect.height / canvas.height);
    canvas.dispatchEvent(new MouseEvent("click", { clientX: cx, clientY: cy }));
  } else if (key === " ") {
    event.preventDefault();
    handleButton("wait");
  } else if (key === "q") {
    handleButton("ability");
  } else if (key === "escape") {
    ui.abilityMode = false;
  } else if (key === "tab") {
    event.preventDefault();
    const heroes = state.units.filter((u) => u.alive && u.side === "hero");
    const idx = heroes.findIndex((u) => u.x === ui.cursor.x && u.y === ui.cursor.y);
    const next = heroes[(idx + 1) % heroes.length];
    if (next) {
      ui.cursor = { x: next.x, y: next.y };
      ui.hoverTile = ui.cursor;
      sfx.select();
    }
  }
  void unit;
});

let lastTime = performance.now();
function tick(now) {
  const dt = Math.min(50, now - lastTime);
  lastTime = now;
  if (!ui.frozen) {
    ui.time = now;
    for (const floater of ui.floaters) floater.t += dt / 1150;
    ui.floaters = ui.floaters.filter((f) => f.t < 1.15);
    for (const effect of ui.effects) effect.t += dt / 680;
    ui.effects = ui.effects.filter((e) => e.t < 1.05);
    for (const uid of Object.keys(ui.unitAnim)) {
      const anim = ui.unitAnim[uid];
      if (anim.flash > 0) {
        anim.flash = Math.max(0, anim.flash - dt / 260);
        if (anim.flash === 0 && anim.x === Math.round(anim.x)) delete ui.unitAnim[uid];
      }
    }
    if (ui.banner) {
      ui.banner.t += dt / 2600;
      if (ui.banner.t > 1) ui.banner = null;
    }
  }
  refreshDerived();
  draw(ctx, state, ui);
  requestAnimationFrame(tick);
}

// Boot: a posed screenshot scene, or chapter 1 with its banner.
const pose = shotName ? poseShot(shotName) : null;
if (pose) {
  state = pose.state;
  ui.frozen = true;
  ui.time = 1000;
  ui.phase = "player";
  ui.hoverTile = pose.hover;
  ui.abilityMode = pose.abilityMode;
  ui.effects = pose.effects || [];
  ui.floaters = pose.floaters || [];
  ui.overlay = pose.overlay || null;
  const unit = currentUnit(state);
  ui.cursor = pose.hover || (unit ? { x: unit.x, y: unit.y } : { x: 0, y: 0 });
} else {
  startChapter(0, false);
}
requestAnimationFrame(tick);
