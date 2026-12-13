// Deterministic screenshot poses. Each scene is a real mid-battle state
// built through the same state/combat code the player uses — units are
// repositioned onto passable tiles, wounded, and the initiative queue is
// rotated so the acting unit leads. Time is frozen and no AI runs.

import { createGame, buildQueue, pushLog } from "./state.js";

function place(state, name, x, y, hp) {
  const unit = state.units.find((u) => u.name === name);
  if (!unit) throw new Error("shot pose: no unit " + name);
  unit.x = x;
  unit.y = y;
  if (hp !== undefined) unit.hp = hp;
  return unit;
}

function rotateQueueTo(state, unit) {
  state.queue = buildQueue(state);
  const idx = state.queue.indexOf(unit.uid);
  state.queue = state.queue.slice(idx).concat(state.queue.slice(0, idx));
}

// Chapter 1: Bram the archer, already advanced to the bridge approach,
// lining up a lethal shot on a wounded husk across the river.
function poseCover() {
  const state = createGame(0, null);
  state.round = 3;
  place(state, "Rowan", 5, 4, 27);
  place(state, "Sella", 4, 3, 28);
  const bram = place(state, "Bram", 4, 4, 24);
  place(state, "Mira", 3, 5, 19);
  place(state, "Odile", 4, 5, 30);
  const husk = place(state, "Ash Husk A", 7, 4, 6);
  place(state, "Ash Husk B", 8, 5, 22);
  place(state, "Cinder Spitter A", 10, 4, 18);
  const huskC = place(state, "Ash Husk C", 8, 3, 15);
  huskC.burnTurns = 2; // Mira's fireball, still smouldering (see log)
  state.units.find((u) => u.name === "Mira").cooldown = 2;
  state.units.find((u) => u.name === "Sella").cooldown = 1;
  place(state, "Smoke Shade A", 9, 6, 20);
  place(state, "Cinder Brute A", 10, 6, 35);
  place(state, "Ash Husk D", 9, 4, 18);
  place(state, "Smoke Shade B", 10, 2, 20);
  state.foesFelled = 0;
  state.log = [];
  pushLog(state, "Rowan strikes Ash Husk A for 8.", "good");
  pushLog(state, "Smoke Shade A misses Sella — Pinewood cover (needed 74%).", "good");
  pushLog(state, "Mira burns Ash Husk C for 9. It catches fire!", "good");
  pushLog(state, "Bram to act — a wounded husk is in range.", "info");
  rotateQueueTo(state, bram);
  // Bram's arrow is mid-flight over the river; the forecast prices it.
  return {
    state, hover: { x: husk.x, y: husk.y }, abilityMode: false,
    effects: [{ kind: "arrow", fromX: bram.x, fromY: bram.y, x: husk.x, y: husk.y, t: 0.74 }],
  };
}

// Chapter 2: Mira aiming a Fireball cross over foes clustered before the
// Lantern Fort, its brute still holding the gate.
function poseAbility() {
  const state = createGame(1, null);
  state.round = 4;
  place(state, "Rowan", 6, 5, 24);
  place(state, "Sella", 5, 3, 21);
  place(state, "Bram", 4, 6, 24);
  const mira = place(state, "Mira", 6, 4, 22);
  place(state, "Odile", 5, 5, 26);
  place(state, "Ash Husk A", 9, 4, 17);
  place(state, "Cinder Spitter A", 8, 3, 18);
  place(state, "Smoke Shade A", 7, 6, 14);
  place(state, "Ash Husk B", 8, 5, 22);
  place(state, "Cinder Brute A", 10, 4, 31);
  place(state, "Cinder Spitter B", 9, 7, 12);
  place(state, "Ash Husk C", 7, 3, 22);
  place(state, "Smoke Shade B", 6, 6, 20);
  place(state, "Cinder Spitter C", 7, 1, 16);
  state.log = [];
  pushLog(state, "Sella skewers Ash Husk C for 7.", "good");
  pushLog(state, "Cinder Brute A holds the Lantern Fort (+3 DEF).", "bad");
  pushLog(state, "Mira raises her Emberstaff — Fireball ready.", "info");
  rotateQueueTo(state, mira);
  // Ember charge swirling around Mira's staff while she aims the cross.
  return {
    state, hover: { x: 8, y: 4 }, abilityMode: true,
    effects: [{ kind: "chargeup", x: mira.x, y: mira.y, t: 0.72, color: "#ffb35c" }],
  };
}

// Chapter 3: Rowan face to face with The Ashlord on ember ground, the
// forecast pricing the counterattack before he commits.
function poseBoss() {
  const state = createGame(2, { rowan: { hp: 6, atk: 2, level: 3 } });
  state.round = 5;
  const rowan = place(state, "Rowan", 5, 4, 31);
  place(state, "Sella", 4, 3, 25);
  place(state, "Bram", 3, 6, 20);
  place(state, "Mira", 3, 5, 22);
  place(state, "Odile", 4, 5, 28);
  const ashlord = place(state, "The Ashlord", 6, 4, 38);
  ashlord.burnTurns = 1; // standing on ember ground
  state.units.find((u) => u.name === "Mira").cooldown = 2;
  place(state, "Cinder Brute A", 8, 3, 30);
  place(state, "Smoke Shade A", 8, 5, 20);
  place(state, "Cinder Spitter A", 10, 2, 18);
  place(state, "Cinder Spitter B", 10, 6, 9);
  place(state, "Ash Husk A", 7, 3, 22);
  place(state, "Ash Husk B", 7, 5, 13);
  place(state, "Smoke Shade B", 6, 7, 20);
  state.foesFelled = 0;
  state.log = [];
  pushLog(state, "Bram riddles Cinder Spitter B for 8.", "good");
  pushLog(state, "The Ashlord advances onto ember ground.", "bad");
  pushLog(state, "Rowan to act — the counterattack is priced below.", "info");
  rotateQueueTo(state, rowan);
  // Rowan's oathblade mid-slash; the forecast prices the counter.
  return {
    state, hover: { x: ashlord.x, y: ashlord.y }, abilityMode: false,
    effects: [{ kind: "slash", x: ashlord.x, y: ashlord.y, t: 0.62, flip: false, color: "#ffe9b0" }],
  };
}

// Chapter-clear overlay over the won river crossing.
function poseVictory() {
  const state = createGame(0, null);
  state.round = 6;
  place(state, "Rowan", 8, 4, 22);
  place(state, "Sella", 10, 3, 18);
  place(state, "Bram", 7, 5, 24);
  place(state, "Mira", 7, 3, 15);
  place(state, "Odile", 8, 5, 26);
  for (const unit of state.units) {
    if (unit.side === "enemy") { unit.alive = false; unit.hp = 0; }
  }
  state.foesFelled = 8;
  state.over = "victory";
  state.log = [];
  pushLog(state, "Victory! The crossing is yours.", "good");
  state.queue = buildQueue(state);
  return {
    state,
    hover: null,
    abilityMode: false,
    effects: [{ kind: "lanternburst", x: 6, y: 4, t: 0.55 }],
    overlay: {
      kind: "victory",
      title: "Chapter Clear!",
      message: state.chapter.winText +
        " Surviving heroes level up: +3 HP, +1 ATK.",
      buttonLabel: "Next Chapter →",
    },
  };
}

export function poseShot(name) {
  if (name === "cover") return poseCover();
  if (name === "ability") return poseAbility();
  if (name === "boss") return poseBoss();
  if (name === "victory") return poseVictory();
  return null;
}
