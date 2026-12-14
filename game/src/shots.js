// Deterministic screenshot poses. Each scene is a real mid-service state
// built through the same state/combat code the player uses — units are
// repositioned onto passable tiles, wounded, seasoned or chilled, and
// the initiative queue is rotated so the acting chef leads. Time is
// frozen and no AI runs, so every number on screen is the game's own.

import { createGame, buildQueue, pushLog } from "./state.js";
import { CHAPTERS } from "./maps.js";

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
  for (const id of ["mara", "rocco", "lina", "theo", "june", "yuki", "pia",
      "bruno", "hank", "nina"]) {
    carry[id] = { hp: services * 2, atk: Math.floor(services / 2), level: services + 1 };
  }
  return carry;
}

// Service 7 cover: all ten chefs on the sushi counter. Lina rides the
// conveyor belt, lining up a lethal frosting shot on a gremlin Theo has
// SEASONED and June is FLANKING, standing on freezer frost. Pia is
// HASTED, Bruno SHIELDED, the heat meter is at 4, and the new Pepper
// Imp and Mold Golem close in from the right.
function poseCover() {
  const state = createGame(6, carryAfter(6));
  state.round = 3;
  state.heat = 4;
  place(state, "Mara", 4, 7, 38);
  place(state, "Rocco", 2, 1, 32);
  const lina = place(state, "Lina", 5, 4, 29);
  place(state, "Theo", 1, 4, 27);
  place(state, "June", 7, 3, 35);
  place(state, "Yuki", 5, 2, 30);
  const pia = place(state, "Pia", 2, 5, 32);
  pia.hastedTurns = 2;
  const bruno = place(state, "Bruno", 5, 6, 40);
  bruno.shield = 12;
  place(state, "Hank", 2, 2, 38);
  place(state, "Nina", 3, 6, 33);
  const gremlin = place(state, "Grease Gremlin B", 7, 4, 9);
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
  place(state, "Pepper Imp A", 11, 2, 22);
  place(state, "Mold Golem A", 9, 7, 47);
  state.units.find((u) => u.name === "Theo").cooldown = 2;
  state.units.find((u) => u.name === "Yuki").cooldown = 1;
  state.foesFelled = 1;
  state.log = [];
  pushLog(state, "Pia slides Bruno a double espresso — HASTED!", "good");
  pushLog(state, "Theo sauces Grease Gremlin B. It is SEASONED!", "good");
  pushLog(state, "June flanks the gremlin — FLANKED +3 DMG, +10 hit!", "good");
  pushLog(state, "Lina rides the conveyor belt — it shifts her east after her turn.", "info");
  rotateQueueTo(state, lina);
  return {
    state, hover: { x: gremlin.x, y: gremlin.y }, abilityMode: false,
    effects: [{ kind: "frosting", fromX: lina.x, fromY: lina.y, x: gremlin.x, y: gremlin.y, t: 0.74 }],
  };
}

// Service 11: Nina aiming Hot Oil Arc over foes clustered around an oil
// barrel at the Golden Ticket Gala — the belt, two tickets and the
// ticket objective all in frame.
function poseAbility() {
  const state = createGame(10, carryAfter(10));
  state.round = 4;
  state.heat = 2;
  state.ticketsCollected = 1;
  place(state, "Mara", 4, 5, 42);
  place(state, "Rocco", 4, 3, 38);
  place(state, "Lina", 3, 6, 36);
  place(state, "Theo", 4, 4, 34);
  place(state, "June", 3, 5, 40);
  place(state, "Yuki", 4, 2, 36);
  place(state, "Pia", 2, 6, 38);
  place(state, "Bruno", 4, 7, 48);
  place(state, "Hank", 3, 3, 44);
  const nina = place(state, "Nina", 5, 6, 38);
  place(state, "Grease Gremlin A", 8, 6, 21);
  place(state, "Paring Sprite A", 7, 5, 18);
  place(state, "Rotten Tomato A", 7, 7, 16);
  place(state, "Chili Imp A", 10, 4, 20);
  place(state, "Mold Golem A", 9, 6, 44);
  place(state, "Stockpot Brute A", 10, 6, 38);
  place(state, "Freezer Phantom A", 10, 1, 26);
  place(state, "Pepper Imp A", 10, 2, 22);
  place(state, "Grease Gremlin B", 9, 3, 25);
  place(state, "Paring Sprite B", 8, 3, 21);
  place(state, "Chili Imp B", 11, 7, 18);
  place(state, "Rotten Tomato B", 9, 7, 14);
  state.log = [];
  pushLog(state, "Mara collects a Golden Ticket (1/3)!", "good");
  pushLog(state, "The conveyor belt carries Rocco east onto the Tile Floor!", "info");
  pushLog(state, "Nina raises the fry basket — Hot Oil Arc ready.", "info");
  rotateQueueTo(state, nina);
  return {
    state, hover: { x: 7, y: 6 }, abilityMode: true,
    effects: [{ kind: "chargeup", x: nina.x, y: nina.y, t: 0.72, color: "#e67e22" }],
  };
}

// Service 12: Mara face to face with the Midnight Critic on a hot
// burner, seasoned by Theo, flanked by June, the kitchen ON FIRE — and
// the Critic below half HP, ENRAGED, his counterattack priced in.
function poseBoss() {
  const state = createGame(11, carryAfter(11));
  state.round = 5;
  state.fireRound = 5;
  const mara = place(state, "Mara", 5, 4, 48);
  place(state, "Rocco", 4, 3, 40);
  place(state, "Lina", 3, 6, 38);
  place(state, "Theo", 3, 5, 36);
  place(state, "June", 6, 5, 43);
  place(state, "Yuki", 4, 2, 38);
  place(state, "Pia", 2, 6, 40);
  const bruno = place(state, "Bruno", 4, 7, 50);
  bruno.shield = 9;
  place(state, "Hank", 3, 3, 46);
  place(state, "Nina", 4, 6, 40);
  const critic = place(state, "The Midnight Critic", 6, 4, 30);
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
  place(state, "Pepper Imp A", 11, 6, 22);
  state.foesFelled = 5;
  state.log = [];
  pushLog(state, "The Midnight Critic is ENRAGED below half HP: +3 ATK, +2 SPD!", "bad");
  pushLog(state, "Theo seasons the Critic — next hit deals +4.", "good");
  pushLog(state, "June flanks the Critic — FLANKED +3 DMG, +10 hit!", "good");
  pushLog(state, "The kitchen is ON FIRE — chefs deal +2 damage!", "good");
  rotateQueueTo(state, mara);
  return {
    state, hover: { x: critic.x, y: critic.y }, abilityMode: false,
    effects: [],
  };
}

// Campaign-complete overlay over the won final service.
function poseVictory() {
  const state = createGame(11, carryAfter(11));
  state.round = 8;
  place(state, "Mara", 9, 4, 41);
  place(state, "Rocco", 8, 3, 36);
  place(state, "Lina", 7, 5, 38);
  place(state, "Theo", 8, 5, 32);
  place(state, "June", 9, 5, 43);
  place(state, "Yuki", 7, 3, 36);
  place(state, "Pia", 8, 6, 41);
  place(state, "Bruno", 9, 6, 48);
  place(state, "Hank", 7, 6, 44);
  place(state, "Nina", 8, 7, 38);
  for (const unit of state.units) {
    if (unit.side === "enemy") { unit.alive = false; unit.hp = 0; }
  }
  state.foesFelled = 14;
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
      message: state.chapter.winText + " " + CHAPTERS.length +
        " services, three acts, one legendary kitchen.",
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
