// Deterministic screenshot poses. Each scene is a real mid-service state
// built through the same state/combat code the player uses — units are
// repositioned onto passable tiles, wounded, seasoned or chilled, and
// the initiative queue is rotated so the acting chef leads. Time is
// frozen and no AI runs, so every number on screen is the game's own.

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

// Level-up carry after n services: +2 HP each, +1 ATK every second.
function carryAfter(services) {
  const carry = {};
  for (const id of ["mara", "rocco", "lina", "theo", "june", "yuki", "pia", "bruno"]) {
    carry[id] = { hp: services * 2, atk: Math.floor(services / 2), level: services + 1 };
  }
  return carry;
}

// Service 6 cover: all eight chefs on the sushi counter, Lina lining up
// a lethal frosting shot on a gremlin Theo has SEASONED, standing on
// freezer frost. Pia is HASTED, Bruno SHIELDED, the heat meter is at 4.
function poseCover() {
  const state = createGame(5, carryAfter(5));
  state.round = 3;
  state.heat = 4;
  place(state, "Mara", 4, 7, 34);
  place(state, "Rocco", 2, 1, 30);
  const lina = place(state, "Lina", 4, 4, 26);
  place(state, "Theo", 1, 4, 24);
  place(state, "June", 3, 3, 32);
  place(state, "Yuki", 5, 2, 27);
  const pia = place(state, "Pia", 3, 6, 29);
  pia.hastedTurns = 2;
  const bruno = place(state, "Bruno", 5, 6, 36);
  bruno.shield = 12;
  const gremlin = place(state, "Grease Gremlin B", 6, 4, 9);
  gremlin.seasoned = true;
  place(state, "Grease Gremlin A", 8, 5, 24);
  place(state, "Chili Imp A", 10, 4, 20);
  place(state, "Freezer Phantom A", 10, 1, 26);
  place(state, "Freezer Phantom B", 9, 6, 19);
  place(state, "Paring Sprite A", 8, 3, 22);
  place(state, "Stockpot Brute A", 10, 6, 41);
  place(state, "Rotten Tomato A", 9, 4, 20);
  place(state, "Paring Sprite B", 7, 6, 24);
  place(state, "Chili Imp B", 10, 2, 17);
  place(state, "Stockpot Brute B", 11, 4, 50);
  place(state, "Rotten Tomato B", 8, 7, 14);
  state.units.find((u) => u.name === "Theo").cooldown = 2;
  state.units.find((u) => u.name === "Yuki").cooldown = 1;
  state.foesFelled = 1;
  state.log = [];
  pushLog(state, "Pia slides Bruno a double espresso — HASTED!", "good");
  pushLog(state, "Theo sauces Grease Gremlin B. It is SEASONED!", "good");
  pushLog(state, "Yuki blinds Freezer Phantom B — eyes streaming.", "good");
  pushLog(state, "Lina to act — a seasoned gremlin on the frost.", "info");
  rotateQueueTo(state, lina);
  return {
    state, hover: { x: gremlin.x, y: gremlin.y }, abilityMode: false,
    effects: [{ kind: "frosting", fromX: lina.x, fromY: lina.y, x: gremlin.x, y: gremlin.y, t: 0.74 }],
  };
}

// Service 5: Theo aiming Sauce Splash over foes clustered before the
// Serving Pass, its brute still holding the pass itself.
function poseAbility() {
  const state = createGame(4, carryAfter(4));
  state.round = 4;
  state.heat = 2;
  place(state, "Mara", 6, 5, 30);
  place(state, "Rocco", 5, 3, 27);
  place(state, "Lina", 4, 6, 28);
  const theo = place(state, "Theo", 6, 4, 26);
  place(state, "June", 5, 5, 31);
  place(state, "Yuki", 4, 2, 28);
  place(state, "Pia", 3, 6, 30);
  place(state, "Bruno", 4, 7, 38);
  place(state, "Rotten Tomato A", 8, 4, 16);
  place(state, "Chili Imp A", 8, 2, 20);
  place(state, "Paring Sprite A", 8, 5, 15);
  place(state, "Grease Gremlin B", 9, 4, 25);
  place(state, "Stockpot Brute A", 10, 4, 38);
  place(state, "Chili Imp B", 9, 7, 13);
  place(state, "Grease Gremlin A", 7, 3, 24);
  place(state, "Paring Sprite B", 6, 6, 21);
  place(state, "Chili Imp C", 7, 1, 18);
  place(state, "Freezer Phantom A", 10, 7, 26);
  place(state, "Grease Gremlin D", 9, 2, 28);
  state.log = [];
  pushLog(state, "Rocco skewers Grease Gremlin A for 8.", "good");
  pushLog(state, "Stockpot Brute A holds the Serving Pass (+3 DEF).", "bad");
  pushLog(state, "Theo raises the ladle — Sauce Splash ready.", "info");
  rotateQueueTo(state, theo);
  return {
    state, hover: { x: 8, y: 4 }, abilityMode: true,
    effects: [{ kind: "chargeup", x: theo.x, y: theo.y, t: 0.72, color: "#e67e22" }],
  };
}

// Service 9: Mara face to face with the Midnight Critic on a hot burner,
// seasoned by Theo, the kitchen ON FIRE, the forecast pricing her combo
// and his counterattack.
function poseBoss() {
  const state = createGame(8, carryAfter(8));
  state.round = 5;
  state.fireRound = 5;
  const mara = place(state, "Mara", 5, 6, 42);
  place(state, "Rocco", 4, 3, 33);
  place(state, "Lina", 3, 6, 29);
  place(state, "Theo", 3, 5, 27);
  place(state, "June", 4, 5, 37);
  place(state, "Yuki", 4, 2, 31);
  place(state, "Pia", 2, 6, 34);
  const bruno = place(state, "Bruno", 4, 7, 44);
  bruno.shield = 9;
  const critic = place(state, "The Midnight Critic", 6, 4, 44);
  critic.burnTurns = 1;
  critic.seasoned = true;
  state.units.find((u) => u.name === "Theo").cooldown = 2;
  place(state, "Stockpot Brute A", 8, 3, 36);
  place(state, "Paring Sprite A", 8, 5, 20);
  place(state, "Chili Imp A", 10, 2, 19);
  place(state, "Chili Imp B", 10, 6, 10);
  place(state, "Grease Gremlin A", 7, 3, 25);
  place(state, "Grease Gremlin B", 7, 5, 14);
  place(state, "Paring Sprite B", 6, 7, 22);
  place(state, "Freezer Phantom A", 10, 4, 26);
  place(state, "Rotten Tomato A", 8, 4, 20);
  state.foesFelled = 5;
  state.log = [];
  pushLog(state, "The kitchen is ON FIRE — chefs deal +2 damage!", "good");
  pushLog(state, "Theo seasons the Critic — next hit deals +4.", "good");
  pushLog(state, "Mara to act — the counterattack is priced below.", "info");
  rotateQueueTo(state, mara);
  return {
    state, hover: { x: critic.x, y: critic.y }, abilityMode: false,
    effects: [],
  };
}

// Campaign-complete overlay over the won final service.
function poseVictory() {
  const state = createGame(8, carryAfter(8));
  state.round = 8;
  place(state, "Mara", 9, 4, 31);
  place(state, "Rocco", 8, 3, 26);
  place(state, "Lina", 7, 5, 30);
  place(state, "Theo", 8, 5, 22);
  place(state, "June", 9, 5, 35);
  place(state, "Yuki", 7, 3, 28);
  place(state, "Pia", 8, 6, 33);
  place(state, "Bruno", 9, 6, 40);
  for (const unit of state.units) {
    if (unit.side === "enemy") { unit.alive = false; unit.hp = 0; }
  }
  state.foesFelled = 13;
  state.over = "victory";
  state.log = [];
  pushLog(state, "Victory! Five stars. The Critic asks for the recipe.", "good");
  state.queue = buildQueue(state);
  return {
    state,
    hover: null,
    abilityMode: false,
    effects: [],
    overlay: {
      kind: "victory",
      title: "Campaign Complete!",
      message: state.chapter.winText + " Nine services, three acts, one legendary kitchen.",
      buttonLabel: "Play Again",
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
