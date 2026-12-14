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

// Service 1: Lina lines up a lethal frosting shot on a gremlin Theo has
// already SEASONED — the forecast prices the +4 combo before she fires.
function poseCover() {
  const state = createGame(0, null);
  state.round = 3;
  place(state, "Mara", 5, 7, 27);
  place(state, "Rocco", 2, 1, 28);
  const lina = place(state, "Lina", 4, 4, 24);
  place(state, "Theo", 1, 4, 19);
  place(state, "June", 3, 7, 30);
  const gremlin = place(state, "Grease Gremlin A", 7, 4, 9);
  gremlin.seasoned = true;
  place(state, "Grease Gremlin B", 8, 5, 22);
  place(state, "Chili Imp A", 10, 4, 18);
  const gremlinC = place(state, "Grease Gremlin C", 8, 3, 15);
  gremlinC.burnTurns = 2;
  state.units.find((u) => u.name === "Theo").cooldown = 2;
  state.units.find((u) => u.name === "Rocco").cooldown = 1;
  place(state, "Paring Sprite A", 9, 6, 20);
  place(state, "Stockpot Brute A", 10, 6, 35);
  place(state, "Grease Gremlin D", 9, 4, 18);
  place(state, "Paring Sprite B", 10, 2, 20);
  state.foesFelled = 0;
  state.log = [];
  pushLog(state, "Mara hits Grease Gremlin A for 8.", "good");
  pushLog(state, "Paring Sprite A misses Rocco — Counter Cover (needed 74%).", "good");
  pushLog(state, "Theo sauces Grease Gremlin A. It is SEASONED!", "good");
  pushLog(state, "Lina to act — a seasoned gremlin is in range.", "info");
  rotateQueueTo(state, lina);
  return {
    state, hover: { x: gremlin.x, y: gremlin.y }, abilityMode: false,
    effects: [{ kind: "frosting", fromX: lina.x, fromY: lina.y, x: gremlin.x, y: gremlin.y, t: 0.74 }],
  };
}

// Service 2: Theo aiming Sauce Splash over foes clustered before the
// Serving Pass, its brute still holding the pass itself.
function poseAbility() {
  const state = createGame(1, null);
  state.round = 4;
  place(state, "Mara", 6, 5, 24);
  place(state, "Rocco", 5, 3, 21);
  place(state, "Lina", 4, 6, 24);
  const theo = place(state, "Theo", 6, 4, 22);
  place(state, "June", 5, 5, 26);
  place(state, "Grease Gremlin A", 8, 4, 17);
  place(state, "Chili Imp A", 8, 3, 18);
  place(state, "Paring Sprite A", 8, 5, 14);
  place(state, "Grease Gremlin B", 9, 4, 22);
  place(state, "Stockpot Brute A", 10, 4, 31);
  place(state, "Chili Imp B", 9, 7, 12);
  place(state, "Grease Gremlin C", 7, 3, 22);
  place(state, "Paring Sprite B", 6, 6, 20);
  place(state, "Chili Imp C", 7, 1, 16);
  state.log = [];
  pushLog(state, "Rocco skewers Grease Gremlin C for 7.", "good");
  pushLog(state, "Stockpot Brute A holds the Serving Pass (+3 DEF).", "bad");
  pushLog(state, "Theo raises the ladle — Sauce Splash ready.", "info");
  rotateQueueTo(state, theo);
  return {
    state, hover: { x: 8, y: 4 }, abilityMode: true,
    effects: [{ kind: "chargeup", x: theo.x, y: theo.y, t: 0.72, color: "#e67e22" }],
  };
}

// Service 3: Mara face to face with the Midnight Critic on a hot burner,
// seasoned by Theo, the forecast pricing her combo and his counter.
function poseBoss() {
  const state = createGame(2, {
    mara: { hp: 6, atk: 2, level: 3 },
    rocco: { hp: 3, atk: 1, level: 2 },
    lina: { hp: 3, atk: 1, level: 2 },
    theo: { hp: 3, atk: 1, level: 2 },
    june: { hp: 3, atk: 1, level: 2 },
  });
  state.round = 5;
  const mara = place(state, "Mara", 5, 6, 31);
  place(state, "Rocco", 4, 3, 25);
  place(state, "Lina", 3, 6, 20);
  place(state, "Theo", 3, 5, 22);
  place(state, "June", 4, 5, 28);
  const critic = place(state, "The Midnight Critic", 6, 4, 38);
  critic.burnTurns = 1;
  critic.seasoned = true;
  state.units.find((u) => u.name === "Theo").cooldown = 2;
  place(state, "Stockpot Brute A", 8, 3, 30);
  place(state, "Paring Sprite A", 8, 5, 20);
  place(state, "Chili Imp A", 10, 2, 18);
  place(state, "Chili Imp B", 10, 6, 9);
  place(state, "Grease Gremlin A", 7, 3, 22);
  place(state, "Grease Gremlin B", 7, 5, 13);
  place(state, "Paring Sprite B", 6, 7, 20);
  state.foesFelled = 0;
  state.log = [];
  pushLog(state, "Lina frosts Chili Imp B for 8. It is CHILLED!", "good");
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
  const state = createGame(2, {
    mara: { hp: 6, atk: 2, level: 3 },
    rocco: { hp: 3, atk: 1, level: 2 },
    lina: { hp: 3, atk: 1, level: 2 },
    theo: { hp: 3, atk: 1, level: 2 },
    june: { hp: 3, atk: 1, level: 2 },
  });
  state.round = 7;
  place(state, "Mara", 9, 4, 22);
  place(state, "Rocco", 8, 3, 18);
  place(state, "Lina", 7, 5, 24);
  place(state, "Theo", 8, 5, 15);
  place(state, "June", 9, 5, 26);
  for (const unit of state.units) {
    if (unit.side === "enemy") { unit.alive = false; unit.hp = 0; }
  }
  state.foesFelled = 8;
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
      message: state.chapter.winText + " Three services, one legendary kitchen.",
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
