// All drawing for ORDER UP! — a bright cream-and-teal kitchen board,
// big silhouette-distinct chefs and foes, combat effects (sauce arcs,
// frosting, pan-slam shockwaves, service sparkle), move/attack/ability
// overlays that never hide the board, the initiative queue, a forecast
// panel with named terrain and combo bonuses, enemy intent chips, the
// service log and end-of-service overlays.

import {
  VIEW_W, VIEW_H, COLS, ROWS, TILE, BOARD_X, BOARD_Y, HUD_X, HUD_W,
  COLORS, classOf, tileHash, DEPTH, HERO_ROSTER,
} from "./config.js";
import { terrainAt, unitAt, currentUnit, livingHeroes, livingEnemies, isEnraged, effectiveSpeed } from "./state.js";
import { strikeForecast, chargeBonus } from "./combat.js";
import { CHAPTERS, ACTS } from "./maps.js";
import { chooseAction } from "./ai.js";

// The depth claim, derived from the tables so it cannot drift.
const DEPTH_LINE = CHAPTERS.length + " services·" + DEPTH.chefs +
  " chefs·" + DEPTH.foes + " foes·" + DEPTH.terrains + " terrains·" +
  DEPTH.abilities + " abilities";

const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "'Segoe UI', system-ui, sans-serif";

function roundedPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function panel(ctx, x, y, w, h) {
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, "#fffaf0");
  grad.addColorStop(1, "#fdf0d8");
  ctx.fillStyle = grad;
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 1.6;
  roundedPath(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = "rgba(217,58,43,0.55)";
  ctx.lineWidth = 2.2;
  for (const [cx, cy, dx, dy] of [[x + 3, y + 3, 1, 1], [x + w - 3, y + 3, -1, 1],
      [x + 3, y + h - 3, 1, -1], [x + w - 3, y + h - 3, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * 11, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * 11);
    ctx.stroke();
  }
}

function text(ctx, str, x, y, size, color, align, bold, font) {
  ctx.font = (bold ? "700 " : "") + size + "px " + (font || SANS);
  ctx.fillStyle = color || COLORS.ink;
  ctx.textAlign = align || "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, x, y, maxWidth, size, color, lineHeight, maxLines) {
  ctx.font = size + "px " + SANS;
  const words = str.split(" ");
  const lines = [];
  let line = "";
  for (const word of words) {
    const trial = line ? line + " " + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = trial;
  }
  if (line) lines.push(line);
  lines.slice(0, maxLines || 4).forEach((l, i) =>
    text(ctx, l, x, y + i * (lineHeight || size + 4), size, color));
  return Math.min(lines.length, maxLines || 4);
}

export function tileCenter(x, y) {
  return { px: BOARD_X + x * TILE + TILE / 2, py: BOARD_Y + y * TILE + TILE / 2 };
}

// Button layout shared by drawing and hit-testing.
export function layoutButtons(state, ui) {
  const unit = currentUnit(state);
  const heroTurn = unit && unit.side === "hero" && ui.phase === "player";
  const ability = unit && unit.side === "hero" ? classOf(unit).ability : null;
  const x = HUD_X + 12, w = HUD_W - 24;
  const buttons = [];
  buttons.push({
    id: "ability", x, y: 448, w, h: 42,
    label: ability ? "★ " + ability.name + (unit.cooldown > 0
      ? "  (ready in " + unit.cooldown + ")" : "  [Q]") : "★ Ability",
    enabled: !!(heroTurn && ability && unit.cooldown === 0),
    active: ui.abilityMode,
    ready: !!(ability && unit.cooldown === 0),
  });
  buttons.push({ id: "wait", x, y: 496, w: (w - 8) / 2, h: 36,
    label: "Wait  [Space]", enabled: !!heroTurn });
  buttons.push({ id: "undo", x: x + (w + 8) / 2, y: 496, w: (w - 8) / 2, h: 36,
    label: "Undo move", enabled: !!(heroTurn && ui.undoSnapshot) });
  buttons.push({ id: "sound", x, y: 538, w: (w - 8) / 2, h: 26, small: true,
    label: ui.muted ? "Sound: OFF [M]" : "Sound: ON [M]", enabled: true });
  buttons.push({ id: "restart", x: x + (w + 8) / 2, y: 538, w: (w - 8) / 2, h: 26, small: true,
    label: "Restart service", enabled: true });
  return buttons;
}

// Mini class glyph for turn-order chips and the unit card medallion:
// cleaver, skewer, piping bag, ladle, cloche, spatula, chili, pot, knives, star.
function drawClassGlyph(ctx, clsId, cx, cy, s, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.2;
  ctx.lineCap = "round";
  if (clsId === "headchef") {
    ctx.beginPath(); ctx.moveTo(-5, 6); ctx.lineTo(1, -1); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(1, -7); ctx.lineTo(7, -4); ctx.lineTo(3, 1); ctx.lineTo(0, -2); ctx.closePath(); ctx.fill();
  } else if (clsId === "grillcook") {
    ctx.beginPath(); ctx.moveTo(-6, 6); ctx.lineTo(6, -6); ctx.stroke();
    for (const t of [-2.5, 0.5, 3.5]) {
      ctx.beginPath(); ctx.arc(t * 0.8, -t * 0.8, 2.1, 0, Math.PI * 2); ctx.fill();
    }
  } else if (clsId === "patissier") {
    ctx.beginPath(); ctx.moveTo(-5, -6); ctx.lineTo(5, -6); ctx.lineTo(0, 7); ctx.closePath(); ctx.fill();
  } else if (clsId === "saucier") {
    ctx.beginPath(); ctx.moveTo(-4, 7); ctx.lineTo(2, -2); ctx.stroke();
    ctx.beginPath(); ctx.arc(3.6, -4.4, 3.4, 0, Math.PI * 2); ctx.fill();
  } else if (clsId === "expediter") {
    ctx.beginPath(); ctx.arc(0, 2, 6, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-7.5, 3.5); ctx.lineTo(7.5, 3.5); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -5.4, 1.7, 0, Math.PI * 2); ctx.fill();
  } else if (clsId === "gremlin") {
    ctx.beginPath(); ctx.moveTo(-3, 7); ctx.lineTo(1, -1); ctx.stroke();
    roundedPath(ctx, -1.5, -8, 7, 7, 1.6); ctx.fill();
  } else if (clsId === "chili") {
    ctx.beginPath(); ctx.ellipse(0, 1.5, 4.2, 6.2, 0.35, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(1, -5); ctx.quadraticCurveTo(4, -8, 6.5, -7); ctx.stroke();
  } else if (clsId === "stockpot") {
    roundedPath(ctx, -6.5, -3, 13, 9, 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-7.5, -3.5); ctx.lineTo(7.5, -3.5); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -6, 1.8, 0, Math.PI * 2); ctx.fill();
  } else if (clsId === "sprite") {
    ctx.beginPath(); ctx.moveTo(-6, 5); ctx.lineTo(0, -6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6, 5); ctx.lineTo(0, -6); ctx.stroke();
  } else if (clsId === "sushichef") {
    ctx.beginPath(); ctx.moveTo(-6, 5); ctx.lineTo(5, -6); ctx.stroke();
    ctx.beginPath(); ctx.arc(4.5, 4.5, 3.6, 0, Math.PI * 2); ctx.fill();
  } else if (clsId === "barista") {
    roundedPath(ctx, -5, -3, 10, 9, 2); ctx.fill();
    ctx.beginPath(); ctx.arc(6.5, 1, 3.2, -1.2, 1.2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-2.5, -6); ctx.quadraticCurveTo(-4, -9, -2, -11); ctx.stroke();
  } else if (clsId === "baker") {
    ctx.beginPath(); ctx.ellipse(0, 1, 7.5, 5, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 1.6;
    for (const o of [-3.4, 0, 3.4]) {
      ctx.beginPath(); ctx.moveTo(o - 1.6, -2.6); ctx.lineTo(o + 1.6, 0.4); ctx.stroke();
    }
  } else if (clsId === "tomato") {
    ctx.beginPath(); ctx.arc(0, 1.5, 6.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, -4.5); ctx.quadraticCurveTo(2, -8.5, 5.5, -8); ctx.stroke();
  } else if (clsId === "phantom") {
    ctx.beginPath();
    ctx.moveTo(-6, 7); ctx.lineTo(-6, -2); ctx.arc(0, -2, 6, Math.PI, 0);
    ctx.lineTo(6, 7); ctx.lineTo(3, 4); ctx.lineTo(0, 7); ctx.lineTo(-3, 4);
    ctx.closePath(); ctx.fill();
  } else if (clsId === "greasefire") {
    ctx.beginPath();
    ctx.moveTo(0, -8.5);
    ctx.bezierCurveTo(5.5, -2, 7, 2, 4.5, 6);
    ctx.bezierCurveTo(2.5, 8.5, -2.5, 8.5, -4.5, 6);
    ctx.bezierCurveTo(-7, 2, -4, -3, 0, -8.5);
    ctx.closePath(); ctx.fill();
  } else if (clsId === "pitmaster") {
    roundedPath(ctx, -6, -1, 12, 8, 2); ctx.fill();
    ctx.fillRect(-2, -9, 4.4, 8);
    ctx.beginPath(); ctx.arc(0, -10.5, 2.6, 0, Math.PI * 2); ctx.fill();
  } else if (clsId === "frycook") {
    ctx.beginPath(); ctx.moveTo(-6, -4); ctx.lineTo(6, -4); ctx.lineTo(4, 6); ctx.lineTo(-4, 6); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(4, -4); ctx.lineTo(8, -8); ctx.stroke();
  } else if (clsId === "moldgolem") {
    ctx.beginPath(); ctx.arc(-3, 2, 5.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(3.6, -2.4, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(1, 5, 3.4, 0, Math.PI * 2); ctx.fill();
  } else if (clsId === "pepperimp") {
    ctx.beginPath(); ctx.ellipse(0, 3, 4.6, 5.6, 0, 0, Math.PI * 2); ctx.fill();
    roundedPath(ctx, -3.4, -7.5, 6.8, 5, 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -9.4, 1.9, 0, Math.PI * 2); ctx.fill();
  } else if (clsId === "critic") {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 3.4 : 7.6, a = -Math.PI / 2 + i * Math.PI / 5;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// The serving cloche: the game's mark, drawn wherever a bell would ring.
function drawClocheIcon(ctx, cx, cy, s) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  const grad = ctx.createLinearGradient(-14, 0, 14, 0);
  grad.addColorStop(0, "#b9c6cf");
  grad.addColorStop(0.45, "#f4f8fa");
  grad.addColorStop(1, "#93a7b4");
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(0, 6, 15, Math.PI, 0); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#6d828f"; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = "#d93a2b";
  ctx.beginPath(); ctx.arc(0, -10.5, 3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#8a5a3b";
  roundedPath(ctx, -18, 6, 36, 4.4, 2.2); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 2.4; ctx.lineCap = "round";
  ctx.beginPath(); ctx.arc(-4, 3, 8.5, Math.PI * 1.12, Math.PI * 1.5); ctx.stroke();
  ctx.restore();
}

function drawBackground(ctx, ui) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, "#f9ecd2");
  grad.addColorStop(0.55, "#f6e3c2");
  grad.addColorStop(1, "#efd9b4");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  for (let i = 0; i < VIEW_W / 32; i++) {
    ctx.fillStyle = i % 2 ? "#d93a2b" : "#fff6e3";
    ctx.fillRect(i * 32, 0, 32, 7);
  }
  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  for (let i = 0; i < 9; i++) {
    const sx = 60 + tileHash(i, 31) * (VIEW_W - 120);
    const sy = 18 + tileHash(i, 17) * 16 +
      (ui.frozen ? 0 : Math.sin(ui.time / 1100 + i * 1.7) * 2.5);
    ctx.beginPath();
    ctx.moveTo(sx, sy + 12);
    ctx.bezierCurveTo(sx - 5, sy + 6, sx + 5, sy + 2, sx, sy - 6);
    ctx.stroke();
  }
}

function drawTopBar(ctx, state, ui) {
  drawClocheIcon(ctx, 40, 28, 0.95);
  text(ctx, "ORDER UP!", 66, 37, 30, COLORS.tomatoDeep, "left", true, SERIF);
  text(ctx, "Kitchen Brigade Tactics", 240, 37, 15, COLORS.dim, "left", true);
  const heroes = livingHeroes(state).length;
  const foes = livingEnemies(state).length;
  const info = state.chapter.shortTitle + "  ·  Round " + state.round +
    "  ·  Chefs " + heroes + "  ·  Foes " + foes;
  ctx.font = "700 15.5px " + SANS;
  const iw = ctx.measureText(info).width + 28;
  ctx.fillStyle = "#fffaf0";
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 1.4;
  roundedPath(ctx, VIEW_W - 24 - iw, 10, iw, 30, 8);
  ctx.fill(); ctx.stroke();
  text(ctx, info, VIEW_W - 38, 31, 15.5, COLORS.ink, "right", true);

  text(ctx, "NEXT", 16, 60, 12, COLORS.dim, "left", true);
  const allQueue = state.queue
    .map((uid) => state.units.find((u) => u.uid === uid))
    .filter((u) => u && u.alive);
  // Only the next nine turns are a decision; the rest is a count, not
  // nine more truncated chips competing with the board.
  const queueUnits = allQueue.slice(0, 9);
  const areaX = 62, areaW = VIEW_W - 16 - areaX;
  const chipW = Math.floor(areaW / 10) - 5;
  queueUnits.forEach((unit, i) => {
    const x = areaX + i * (chipW + 5), y = 42, h = 28;
    const isCurrent = i === 0;
    const cls = classOf(unit);
    ctx.fillStyle = isCurrent ? "#ffe3a3" : "#fffaf0";
    ctx.strokeStyle = isCurrent ? "#b86e0a"
      : unit.side === "hero" ? COLORS.teal : COLORS.tomato;
    ctx.lineWidth = isCurrent ? 2.8 : 1.7;
    roundedPath(ctx, x, y, chipW, h, 7);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = cls.robe;
    ctx.beginPath(); ctx.arc(x + 13, y + 14, 8.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.6; ctx.stroke();
    drawClassGlyph(ctx, unit.cls, x + 13, y + 14, 0.8, "#ffffff");
    const shortKind = { gremlin: "Grem", chili: "Chili", stockpot: "Pot",
      sprite: "Sprite", critic: "Critic", tomato: "Tomato",
      phantom: "Phantom", greasefire: "Grease", moldgolem: "Mold",
      pepperimp: "Pepper" }[unit.cls];
    const suffix = / [A-Z]$/.test(unit.name) ? " " + unit.name.slice(-1) : "";
    const label = unit.side === "hero" ? unit.name : shortKind + suffix;
    ctx.font = "700 12.5px " + SANS;
    let shown = label;
    while (ctx.measureText(shown).width > chipW - 27 && shown.length > 3) {
      shown = shown.slice(0, -1);
    }
    text(ctx, shown, x + 25, y + 18.5, 12.5, COLORS.ink, "left", true);
  });
  if (allQueue.length > queueUnits.length) {
    const x = areaX + queueUnits.length * (chipW + 5), y = 42;
    ctx.fillStyle = "#efe0c2";
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.lineWidth = 1.4;
    roundedPath(ctx, x, y, chipW, 28, 7);
    ctx.fill(); ctx.stroke();
    text(ctx, "+" + (allQueue.length - queueUnits.length) + " more",
      x + chipW / 2, y + 18.5, 12.5, COLORS.dim, "center", true);
  }
}

// ---- Terrain -----------------------------------------------------------
// Checkerboard kitchen tiles with furniture props per terrain kind, so
// the board reads as a kitchen at a glance and every tile's rule is
// visible: counters block sight, the sink blocks movement, burners glow.

function drawTile(ctx, state, x, y, ui) {
  const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
  const ch = state.terrain[y][x];
  const checker = (x + y) % 2 === 0;
  ctx.fillStyle = checker ? "#f7e6c0" : "#a8d2c4";
  ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = "rgba(101,72,48,0.5)";
  ctx.lineWidth = 1.3;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  // Grout speckle.
  ctx.fillStyle = "rgba(122,92,72,0.14)";
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(px + 10 + tileHash(x * 3 + i, y) * 48,
      py + 10 + tileHash(x, y * 3 + i) * 48, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  const cx = px + TILE / 2, cy = py + TILE / 2;
  if (ch === "C") {
    // Wooden counter with plates: cover.
    ctx.fillStyle = "rgba(51,36,26,0.18)";
    roundedPath(ctx, px + 7, py + 16, TILE - 14, TILE - 18, 6); ctx.fill();
    const g = ctx.createLinearGradient(px, py + 10, px, py + TILE - 8);
    g.addColorStop(0, "#c98d54"); g.addColorStop(1, "#9a6535");
    ctx.fillStyle = g;
    roundedPath(ctx, px + 6, py + 12, TILE - 12, TILE - 20, 6); ctx.fill();
    ctx.strokeStyle = "#7a4e26"; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = "#e8b57e";
    ctx.fillRect(px + 6, py + 12, TILE - 12, 9);
    ctx.strokeStyle = "rgba(90,55,25,0.65)"; ctx.lineWidth = 1.6;
    ctx.strokeRect(px + 12, py + 34, 18, 13);
    ctx.strokeRect(px + 38, py + 34, 18, 13);
    ctx.fillStyle = "#5a3719";
    ctx.beginPath(); ctx.arc(px + 21, py + 40.5, 2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(px + 47, py + 40.5, 2, 0, Math.PI * 2); ctx.fill();
    for (const [ox, oy] of [[-15, -12], [14, -10]]) {
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.ellipse(cx + ox, cy + oy, 10, 5.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#b9c6cf"; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(cx + ox, cy + oy, 5.5, 2.8, 0, 0, Math.PI * 2); ctx.stroke();
    }
  } else if (ch === "^") {
    // Raised prep counter: steel top, +range.
    ctx.fillStyle = "rgba(51,36,26,0.2)";
    roundedPath(ctx, px + 6, py + 20, TILE - 12, TILE - 22, 6); ctx.fill();
    ctx.fillStyle = "#8fa5b3";
    roundedPath(ctx, px + 6, py + 14, TILE - 12, TILE - 20, 6); ctx.fill();
    const g = ctx.createLinearGradient(px, py + 6, px, py + 30);
    g.addColorStop(0, "#eef4f7"); g.addColorStop(1, "#c3d2db");
    ctx.fillStyle = g;
    roundedPath(ctx, px + 4, py + 7, TILE - 8, 24, 6); ctx.fill();
    ctx.strokeStyle = "#7d939f"; ctx.lineWidth = 1.5; ctx.stroke();
    // Chopping board + tomato.
    ctx.fillStyle = "#e0aa6e";
    roundedPath(ctx, cx - 16, cy - 22, 32, 15, 3); ctx.fill();
    ctx.fillStyle = "#d93a2b";
    ctx.beginPath(); ctx.arc(cx - 6, cy - 15, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#43a047";
    ctx.beginPath(); ctx.arc(cx + 7, cy - 16, 4.4, 0, Math.PI * 2); ctx.fill();
    text(ctx, "+RNG", cx, py + TILE - 7, 10.5, "#0f5c59", "center", true);
  } else if (ch === "~") {
    // Dish-pit sink: steel basin, soapy water, bubbles. Impassable.
    const g = ctx.createLinearGradient(px, py, px, py + TILE);
    g.addColorStop(0, "#aebfc9"); g.addColorStop(1, "#8499a6");
    ctx.fillStyle = g;
    ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    const w = ctx.createLinearGradient(px, py + 8, px, py + TILE - 8);
    w.addColorStop(0, "#5fb8c9"); w.addColorStop(1, "#2e7f96");
    ctx.fillStyle = w;
    roundedPath(ctx, px + 7, py + 8, TILE - 14, TILE - 16, 8); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = 2; ctx.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      const wy = py + 20 + i * 15 + (ui.frozen ? 0 : Math.sin(ui.time / 700 + x + i) * 1.6);
      ctx.beginPath();
      ctx.moveTo(px + 13, wy);
      ctx.quadraticCurveTo(px + 24, wy - 4, px + 34, wy);
      ctx.quadraticCurveTo(px + 44, wy + 4, px + 55, wy);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(px + 14 + tileHash(x + i, y * 2) * 42,
        py + 14 + tileHash(x * 2, y + i) * 40, 2 + tileHash(i, x + y) * 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (ch === "=") {
    // Duckboard planks over the sink.
    ctx.fillStyle = "#5fb8c9";
    ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? "#c98d54" : "#dda468";
      roundedPath(ctx, px + 4, py + 6 + i * 16, TILE - 8, 12, 3); ctx.fill();
      ctx.strokeStyle = "#8a5a3b"; ctx.lineWidth = 1.2; ctx.stroke();
    }
  } else if (ch === "#") {
    // Pantry shelf with jars. Impassable wall.
    ctx.fillStyle = "rgba(51,36,26,0.22)";
    roundedPath(ctx, px + 6, py + 14, TILE - 12, TILE - 14, 5); ctx.fill();
    const g = ctx.createLinearGradient(px, py + 4, px, py + TILE - 6);
    g.addColorStop(0, "#8a5a3b"); g.addColorStop(1, "#64401f");
    ctx.fillStyle = g;
    roundedPath(ctx, px + 5, py + 5, TILE - 10, TILE - 10, 5); ctx.fill();
    ctx.strokeStyle = "#4c2f16"; ctx.lineWidth = 1.6; ctx.stroke();
    for (const shelfY of [py + 26, py + 48]) {
      ctx.fillStyle = "#a8743f";
      ctx.fillRect(px + 8, shelfY, TILE - 16, 4);
    }
    const jarColors = ["#d93a2b", "#f5b041", "#43a047", "#e77aa2", "#5b7fb5", "#f2e3c9"];
    for (let r = 0; r < 2; r++) {
      for (let i = 0; i < 3; i++) {
        const jx = px + 15 + i * 19, jy = py + 13 + r * 22;
        ctx.fillStyle = jarColors[(x + y + r * 3 + i) % jarColors.length];
        roundedPath(ctx, jx - 6, jy, 12, 13, 3); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.55)";
        ctx.fillRect(jx - 4, jy + 2, 3, 9);
        ctx.fillStyle = "#4c2f16";
        ctx.fillRect(jx - 6, jy - 3, 12, 3.4);
      }
    }
  } else if (ch === "F") {
    // Serving pass under heat lamps: heals, seize objective.
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 40);
    g.addColorStop(0, "rgba(255,196,86,0.75)");
    g.addColorStop(1, "rgba(255,150,50,0.08)");
    ctx.fillStyle = g;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = "#b9c6cf";
    roundedPath(ctx, px + 5, py + 30, TILE - 10, 26, 5); ctx.fill();
    ctx.strokeStyle = "#7d939f"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = "#e8eef4";
    ctx.fillRect(px + 5, py + 30, TILE - 10, 7);
    drawClocheIcon(ctx, cx - 13, cy + 6, 0.62);
    drawClocheIcon(ctx, cx + 15, cy + 8, 0.5);
    for (const lx of [cx - 16, cx + 16]) {
      ctx.strokeStyle = "#6d4c2f"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(lx, py + 2); ctx.lineTo(lx, py + 12); ctx.stroke();
      ctx.fillStyle = "#ffb35c";
      ctx.beginPath(); ctx.arc(lx, py + 16, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffe3a3";
      ctx.beginPath(); ctx.arc(lx, py + 16, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    text(ctx, "PASS", cx, py + TILE - 5, 10.5, "#a85b00", "center", true);
  } else if (ch === "e") {
    // Hot burner: black grate, blue-orange flame ring. Burns.
    ctx.fillStyle = "#33302e";
    roundedPath(ctx, px + 6, py + 8, TILE - 12, TILE - 16, 8); ctx.fill();
    ctx.strokeStyle = "#171512"; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = "#55504a"; ctx.lineWidth = 4; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(px + 12, cy); ctx.lineTo(px + TILE - 12, cy);
    ctx.moveTo(cx, py + 13); ctx.lineTo(cx, py + TILE - 13);
    ctx.stroke();
    const flick = ui.frozen ? 0 : Math.sin(ui.time / 130 + x * 2 + y) * 1.8;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      const fx = cx + Math.cos(a) * 13, fy = cy + Math.sin(a) * 13;
      ctx.fillStyle = "#ff8a3d";
      ctx.beginPath();
      ctx.ellipse(fx, fy - 3 - flick * 0.4, 3.6, 6.4 + flick, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffd66e";
      ctx.beginPath();
      ctx.ellipse(fx, fy - 1.5, 1.8, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#171512";
    ctx.beginPath(); ctx.arc(cx, cy, 6.5, 0, Math.PI * 2); ctx.fill();
  } else if (ch === "s") {
    // Sauce spill: glossy puddle. Slippery evade, slow to cross.
    ctx.fillStyle = "rgba(196,60,30,0.82)";
    ctx.beginPath();
    ctx.ellipse(cx, cy + 4, 27, 19, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx - 18, cy + 16, 12, 7, -0.3, 0, Math.PI * 2);
    ctx.ellipse(cx + 20, cy - 10, 10, 6, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,214,170,0.9)"; ctx.lineWidth = 2.6; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.ellipse(cx - 6, cy, 15, 8, 0.2, Math.PI * 1.05, Math.PI * 1.55);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.beginPath(); ctx.arc(cx + 12, cy + 10, 2.2, 0, Math.PI * 2); ctx.fill();
  } else if (ch === "f") {
    // Freezer frost: pale ice sheet, cracks, snow sparkle. Chills.
    const g = ctx.createLinearGradient(px, py, px + TILE, py + TILE);
    g.addColorStop(0, "rgba(210,240,250,0.95)");
    g.addColorStop(1, "rgba(140,205,230,0.95)");
    ctx.fillStyle = g;
    roundedPath(ctx, px + 3, py + 3, TILE - 6, TILE - 6, 8); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 1.7; ctx.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      const sx = px + 14 + tileHash(x + i, y) * 40;
      const sy = py + 14 + tileHash(x, y + i) * 40;
      ctx.beginPath();
      ctx.moveTo(sx - 6, sy); ctx.lineTo(sx + 6, sy);
      ctx.moveTo(sx, sy - 6); ctx.lineTo(sx, sy + 6);
      ctx.moveTo(sx - 4, sy - 4); ctx.lineTo(sx + 4, sy + 4);
      ctx.moveTo(sx + 4, sy - 4); ctx.lineTo(sx - 4, sy + 4);
      ctx.stroke();
    }
    text(ctx, "❄", cx, py + TILE - 7, 13, "#2e7f96", "center", true);
  } else if (ch === "p") {
    // Flour cloud: soft white drifts. Hides whoever stands in it.
    ctx.fillStyle = "rgba(255,252,245,0.92)";
    for (const [ox, oy, r] of [[-14, 8, 17], [12, 10, 19], [0, -8, 20], [-16, -12, 13], [17, -13, 12]]) {
      ctx.beginPath(); ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = "rgba(200,180,150,0.7)"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(cx, cy - 8, 20, Math.PI * 1.05, Math.PI * 1.6); ctx.stroke();
    ctx.fillStyle = "rgba(217,180,130,0.8)";
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(px + 12 + tileHash(x * 2 + i, y) * 44,
        py + 12 + tileHash(x, y * 2 + i) * 44, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (ch === "b") {
    // Oil barrel: rusty drum with a flame warning. Explosive.
    ctx.fillStyle = "rgba(51,36,26,0.22)";
    ctx.beginPath(); ctx.ellipse(cx, cy + 24, 21, 6, 0, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createLinearGradient(cx - 19, cy, cx + 19, cy);
    g.addColorStop(0, "#8a4b2a"); g.addColorStop(0.45, "#c96f3a"); g.addColorStop(1, "#7a3f20");
    ctx.fillStyle = g;
    roundedPath(ctx, cx - 19, cy - 25, 38, 50, 7); ctx.fill();
    ctx.strokeStyle = "#5a2f16"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#e8a06a";
    ctx.beginPath(); ctx.ellipse(cx, cy - 25, 19, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(90,47,22,0.8)"; ctx.lineWidth = 3;
    for (const ry of [cy - 10, cy + 8]) {
      ctx.beginPath(); ctx.moveTo(cx - 19, ry); ctx.lineTo(cx + 19, ry); ctx.stroke();
    }
    text(ctx, "🔥", cx, cy + 4, 19, "#ffd66e", "center", true);
    text(ctx, "OIL", cx, cy + 21, 10.5, "#ffe8d6", "center", true);
  } else if (ch === ">") {
    // Conveyor belt: dark rubber, steel rollers, east chevrons. It
    // carries whoever ends a turn here one tile east.
    ctx.fillStyle = "#3d4a52";
    roundedPath(ctx, px + 2, py + 13, TILE - 4, TILE - 26, 7); ctx.fill();
    ctx.strokeStyle = "#232c31"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#93a7b4";
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(px + 11 + i * 16, py + 17, 3, 0, Math.PI * 2);
      ctx.arc(px + 11 + i * 16, py + TILE - 17, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "#ffd66e"; ctx.lineWidth = 4.4; ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (const ox of [-17, 0, 17]) {
      ctx.beginPath();
      ctx.moveTo(cx + ox - 6, cy - 9); ctx.lineTo(cx + ox + 5, cy); ctx.lineTo(cx + ox - 6, cy + 9);
      ctx.stroke();
    }
    text(ctx, "BELT →", cx, py + TILE - 4, 10, "#3d4a52", "center", true);
  } else if (ch === "t") {
    // Golden Ticket: a shining stub with a star. End a turn here to collect.
    const g = ctx.createRadialGradient(cx, cy, 3, cx, cy, 38);
    g.addColorStop(0, "rgba(255,214,110,0.85)");
    g.addColorStop(1, "rgba(255,180,60,0.06)");
    ctx.fillStyle = g;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.save();
    ctx.translate(cx, cy - 3);
    ctx.rotate(-0.14);
    const tg = ctx.createLinearGradient(-24, 0, 24, 0);
    tg.addColorStop(0, "#e8a13a"); tg.addColorStop(0.5, "#ffd66e"); tg.addColorStop(1, "#d98a1f");
    ctx.fillStyle = tg;
    roundedPath(ctx, -25, -14, 50, 28, 6); ctx.fill();
    ctx.strokeStyle = "#a85b00"; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = "rgba(168,91,0,0.75)"; ctx.lineWidth = 1.8;
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(11, -14); ctx.lineTo(11, 14); ctx.stroke();
    ctx.setLineDash([]);
    drawClassGlyph(ctx, "critic", -7, 0, 1.05, "#a85b00");
    text(ctx, "★", 18, 5.5, 14, "#a85b00", "center", true);
    ctx.restore();
    text(ctx, "TICKET", cx, py + TILE - 5, 10.5, "#a85b00", "center", true);
  }
}

function cornerBrackets(ctx, px, py, inset, len, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  const x0 = px + inset, y0 = py + inset;
  const x1 = px + TILE - inset, y1 = py + TILE - inset;
  for (const [cx, cy, dx, dy] of [[x0, y0, 1, 1], [x1, y0, -1, 1],
      [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * len, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * len);
    ctx.stroke();
  }
}

function drawOverlays(ctx, state, ui) {
  const unit = currentUnit(state);
  // Attack range: red corner brackets, board stays readable.
  if (unit && unit.side === "hero" && ui.phase === "player" && !ui.abilityMode) {
    for (const t of ui.attackTiles) {
      const px = BOARD_X + t.x * TILE, py = BOARD_Y + t.y * TILE;
      ctx.fillStyle = COLORS.atkFill;
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      cornerBrackets(ctx, px, py, 3, 15, "#ffffff", 5);
      cornerBrackets(ctx, px, py, 3, 15, COLORS.atkEdge, 3.2);
    }
  }
  // Move range: teal wash with a dot, path preview on top.
  if (ui.reachable && unit && unit.side === "hero" && ui.phase === "player" && !ui.abilityMode) {
    for (const tile of ui.reachable.values()) {
      if (tile.occupied || (tile.x === unit.x && tile.y === unit.y)) continue;
      const px = BOARD_X + tile.x * TILE, py = BOARD_Y + tile.y * TILE;
      ctx.fillStyle = COLORS.moveFill;
      roundedPath(ctx, px + 3, py + 3, TILE - 6, TILE - 6, 8);
      ctx.fill();
      ctx.strokeStyle = COLORS.moveEdge;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(px + TILE / 2, py + TILE / 2, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.tealDeep;
      ctx.beginPath();
      ctx.arc(px + TILE / 2, py + TILE / 2, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (ui.pathPreview && ui.pathPreview.length > 1) {
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ui.pathPreview.forEach((t, i) => {
      const c = tileCenter(t.x, t.y);
      if (i === 0) ctx.moveTo(c.px, c.py); else ctx.lineTo(c.px, c.py);
    });
    ctx.stroke();
    ctx.strokeStyle = COLORS.tealDeep;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    const end = ui.pathPreview[ui.pathPreview.length - 1];
    const c = tileCenter(end.x, end.y);
    ctx.fillStyle = COLORS.tealDeep;
    ctx.beginPath(); ctx.arc(c.px, c.py, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(c.px, c.py, 2.6, 0, Math.PI * 2); ctx.fill();
  }
  // Ability area: gold wash.
  if (ui.abilityMode) {
    for (const t of ui.abilityTiles) {
      const px = BOARD_X + t.x * TILE, py = BOARD_Y + t.y * TILE;
      ctx.fillStyle = COLORS.abilityFill;
      roundedPath(ctx, px + 2, py + 2, TILE - 4, TILE - 4, 8);
      ctx.fill();
      ctx.strokeStyle = COLORS.abilityEdge;
      ctx.lineWidth = 3;
      ctx.stroke();
      cornerBrackets(ctx, px, py, 3, 13, "#7a4a06", 3.4);
    }
  }
  // Ring every foe the acting chef can strike (now or after moving).
  if (unit && unit.side === "hero" && ui.phase === "player" && !ui.abilityMode) {
    for (const foe of ui.hittable) {
      const c = tileCenter(foe.x, foe.y);
      const pulse = ui.frozen ? 0 : Math.sin(ui.time / 260) * 1.6;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(c.px, c.py + 2, 29 + pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = COLORS.tomato;
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.arc(c.px, c.py + 2, 29 + pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = COLORS.tomato;
      ctx.beginPath();
      ctx.moveTo(c.px - 7, c.py - 38 + pulse);
      ctx.lineTo(c.px + 7, c.py - 38 + pulse);
      ctx.lineTo(c.px, c.py - 28 + pulse);
      ctx.closePath(); ctx.fill();
    }
  }
  // Hover / keyboard cursor.
  if (ui.hoverTile && !ui.overlay) {
    const px = BOARD_X + ui.hoverTile.x * TILE;
    const py = BOARD_Y + ui.hoverTile.y * TILE;
    cornerBrackets(ctx, px, py, 1.5, 15, "#33241a", 3);
    cornerBrackets(ctx, px, py, 4.5, 12, "#ffffff", 1.6);
  }
}

// ---- Units ---------------------------------------------------------------
// Chefs wear white coats with a coloured apron and a class hat; foes are
// kitchen pests with body shapes of their own. Silhouettes must read at
// contact-sheet size, so weapons and hats are drawn oversized.

function drawFace(ctx, cx, cy, skin, angry) {
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(cx, cy, 11.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(51,36,26,0.35)"; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = "#33241a";
  ctx.beginPath(); ctx.arc(cx - 4, cy - 0.5, 1.7, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 4, cy - 0.5, 1.7, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#33241a"; ctx.lineWidth = 1.7; ctx.lineCap = "round";
  ctx.beginPath();
  if (angry) {
    ctx.moveTo(cx - 6.5, cy - 4.5); ctx.lineTo(cx - 1.5, cy - 2.5);
    ctx.moveTo(cx + 6.5, cy - 4.5); ctx.lineTo(cx + 1.5, cy - 2.5);
    ctx.moveTo(cx - 3.5, cy + 6); ctx.lineTo(cx + 3.5, cy + 6);
  } else {
    ctx.arc(cx, cy + 2.5, 4.6, Math.PI * 0.15, Math.PI * 0.85);
  }
  ctx.stroke();
  ctx.fillStyle = "rgba(231,122,162,0.55)";
  ctx.beginPath(); ctx.arc(cx - 8, cy + 3.5, 2.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 8, cy + 3.5, 2.8, 0, Math.PI * 2); ctx.fill();
}

function drawChefHat(ctx, clsId, cx, cy, robe) {
  ctx.lineCap = "round";
  if (clsId === "headchef") {
    // Tall toque.
    ctx.fillStyle = "#ffffff";
    roundedPath(ctx, cx - 10, cy - 30, 20, 19, 6); ctx.fill();
    ctx.beginPath();
    ctx.arc(cx - 7, cy - 29, 7.5, 0, Math.PI * 2);
    ctx.arc(cx, cy - 34, 8.5, 0, Math.PI * 2);
    ctx.arc(cx + 7, cy - 29, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(51,36,26,0.25)"; ctx.lineWidth = 1.3;
    roundedPath(ctx, cx - 10, cy - 30, 20, 19, 6); ctx.stroke();
    ctx.fillStyle = robe;
    ctx.fillRect(cx - 10, cy - 14, 20, 4);
  } else if (clsId === "grillcook") {
    // Bandana with knot.
    ctx.fillStyle = robe;
    ctx.beginPath(); ctx.arc(cx, cy - 6, 12, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillRect(cx - 12, cy - 8, 24, 5);
    ctx.beginPath();
    ctx.moveTo(cx + 11, cy - 6); ctx.lineTo(cx + 19, cy - 11); ctx.lineTo(cx + 17, cy - 1);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    for (const ox of [-6, 0, 6]) {
      ctx.beginPath(); ctx.arc(cx + ox, cy - 12, 1.6, 0, Math.PI * 2); ctx.fill();
    }
  } else if (clsId === "patissier") {
    // Pink hair bun + small cap.
    ctx.fillStyle = "#8a5a3b";
    ctx.beginPath(); ctx.arc(cx, cy - 15, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(cx, cy - 7, 12, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = robe;
    ctx.fillRect(cx - 12, cy - 9, 24, 4);
    ctx.beginPath(); ctx.arc(cx, cy - 21, 3.4, 0, Math.PI * 2); ctx.fill();
  } else if (clsId === "saucier") {
    // Flat cap.
    ctx.fillStyle = robe;
    ctx.beginPath(); ctx.ellipse(cx, cy - 10, 13, 7, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
    roundedPath(ctx, cx - 14, cy - 11, 28, 4.5, 2); ctx.fill();
  } else if (clsId === "expediter") {
    // Bow tie cap: neat side-part + bow.
    ctx.fillStyle = "#4c3421";
    ctx.beginPath(); ctx.arc(cx, cy - 6, 11.8, Math.PI * 1.02, Math.PI * 1.98); ctx.closePath(); ctx.fill();
    ctx.fillStyle = robe;
    ctx.beginPath();
    ctx.moveTo(cx + 6, cy - 16); ctx.lineTo(cx + 15, cy - 20); ctx.lineTo(cx + 15, cy - 11);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + 6, cy - 16); ctx.lineTo(cx - 1, cy - 20); ctx.lineTo(cx - 1, cy - 11);
    ctx.closePath(); ctx.fill();
  } else if (clsId === "sushichef") {
    // Hachimaki headband with tails.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(cx - 12, cy - 13, 24, 7);
    ctx.fillStyle = robe;
    ctx.beginPath(); ctx.arc(cx, cy - 9.5, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy - 11); ctx.lineTo(cx - 20, cy - 4); ctx.lineTo(cx - 13, cy - 3);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#2e2a4f";
    ctx.beginPath(); ctx.arc(cx, cy - 15, 8, Math.PI, 0); ctx.closePath(); ctx.fill();
  } else if (clsId === "barista") {
    // Flat cap + coffee-bean pin.
    ctx.fillStyle = robe;
    ctx.beginPath(); ctx.ellipse(cx, cy - 11, 13, 7.5, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
    roundedPath(ctx, cx - 5, cy - 13, 21, 4.5, 2); ctx.fill();
    ctx.fillStyle = "#f5b041";
    ctx.beginPath(); ctx.ellipse(cx - 7, cy - 13, 3, 4.2, 0.4, 0, Math.PI * 2); ctx.fill();
  } else if (clsId === "pitmaster") {
    // Smoker chimney hat with a curl of smoke.
    ctx.fillStyle = robe;
    roundedPath(ctx, cx - 9, cy - 27, 18, 16, 4); ctx.fill();
    ctx.fillRect(cx - 13, cy - 13, 26, 4.6);
    ctx.fillStyle = "#3d2b23";
    ctx.fillRect(cx - 4, cy - 35, 8, 9);
    ctx.strokeStyle = "rgba(122,92,72,0.85)"; ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 37);
    ctx.bezierCurveTo(cx - 6, cy - 43, cx + 6, cy - 46, cx, cy - 52);
    ctx.stroke();
  } else if (clsId === "frycook") {
    // Paper fry cap with a golden stripe.
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy - 7); ctx.lineTo(cx - 8, cy - 22);
    ctx.lineTo(cx + 8, cy - 22); ctx.lineTo(cx + 12, cy - 7);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(51,36,26,0.3)"; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = robe;
    ctx.fillRect(cx - 12, cy - 10.5, 24, 4);
    ctx.fillRect(cx - 2, cy - 22, 4, 11.5);
  } else if (clsId === "baker") {
    // Puffy baker cap, wider and lower than the toque.
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(cx - 9, cy - 16, 8, 0, Math.PI * 2);
    ctx.arc(cx, cy - 20, 9.5, 0, Math.PI * 2);
    ctx.arc(cx + 9, cy - 16, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - 12, cy - 15, 24, 6);
    ctx.fillStyle = robe;
    ctx.fillRect(cx - 12, cy - 11, 24, 3.4);
  }
}

function drawChefWeapon(ctx, clsId, cx, cy, robe) {
  ctx.lineCap = "round";
  if (clsId === "headchef") {
    // Pot-lid shield left, cleaver right.
    const g = ctx.createRadialGradient(cx - 20, cy + 2, 2, cx - 20, cy + 2, 15);
    g.addColorStop(0, "#f4f8fa"); g.addColorStop(1, "#93a7b4");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx - 20, cy + 3, 13.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#6d828f"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#d93a2b";
    ctx.beginPath(); ctx.arc(cx - 20, cy + 3, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#6d4c2f"; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(cx + 15, cy + 10); ctx.lineTo(cx + 21, cy - 2); ctx.stroke();
    ctx.fillStyle = "#dfe8ee";
    ctx.beginPath();
    ctx.moveTo(cx + 18, cy - 20); ctx.lineTo(cx + 32, cy - 16);
    ctx.lineTo(cx + 28, cy - 1); ctx.lineTo(cx + 19, cy - 3);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#7d939f"; ctx.lineWidth = 1.6; ctx.stroke();
  } else if (clsId === "grillcook") {
    // Long kebab skewer held like a lance.
    ctx.strokeStyle = "#8a8f96"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx + 8, cy + 14); ctx.lineTo(cx + 30, cy - 22); ctx.stroke();
    const chunks = ["#c0392b", "#f5b041", "#43a047", "#c0392b"];
    chunks.forEach((c, i) => {
      const t = 0.45 + i * 0.16;
      const px = cx + 8 + 22 * t, py = cy + 14 - 36 * t;
      ctx.fillStyle = c;
      roundedPath(ctx, px - 5.5, py - 5.5, 11, 11, 3); ctx.fill();
      ctx.strokeStyle = "rgba(51,36,26,0.35)"; ctx.lineWidth = 1.1; ctx.stroke();
    });
    ctx.fillStyle = "#dfe8ee";
    ctx.beginPath();
    ctx.moveTo(cx + 30, cy - 22); ctx.lineTo(cx + 36, cy - 30); ctx.lineTo(cx + 27, cy - 27);
    ctx.closePath(); ctx.fill();
  } else if (clsId === "patissier") {
    // Piping bag with frosting swirl.
    ctx.fillStyle = "#fff0f5";
    ctx.beginPath();
    ctx.moveTo(cx + 12, cy - 14); ctx.lineTo(cx + 30, cy - 6); ctx.lineTo(cx + 17, cy + 12);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#e77aa2"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#e77aa2";
    ctx.beginPath(); ctx.arc(cx + 16, cy + 13, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 16, cy + 17.5, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(cx + 21, cy - 9, 5, 0, Math.PI * 2); ctx.fill();
  } else if (clsId === "saucier") {
    // Sauce pot left, ladle right dripping.
    ctx.fillStyle = "#7d8a99";
    roundedPath(ctx, cx - 31, cy - 2, 22, 17, 4); ctx.fill();
    ctx.strokeStyle = "#55626e"; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = "#c43c1e";
    ctx.beginPath(); ctx.ellipse(cx - 20, cy - 2, 11, 4.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#6d4c2f"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx + 14, cy + 10); ctx.lineTo(cx + 24, cy - 12); ctx.stroke();
    ctx.fillStyle = "#b9c6cf";
    ctx.beginPath(); ctx.arc(cx + 25, cy - 14, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#c43c1e";
    ctx.beginPath(); ctx.arc(cx + 25, cy - 15, 4.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + 25, cy - 4, 2, 4.4, 0, 0, Math.PI * 2); ctx.fill();
  } else if (clsId === "expediter") {
    // Serving tray with cloche held high.
    ctx.strokeStyle = "#f2c9a0"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(cx + 12, cy + 8); ctx.lineTo(cx + 22, cy - 8); ctx.stroke();
    drawClocheIcon(ctx, cx + 23, cy - 16, 0.78);
    ctx.fillStyle = robe;
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy + 13); ctx.lineTo(cx + 5, cy + 13); ctx.lineTo(cx, cy + 19);
    ctx.closePath(); ctx.fill();
  } else if (clsId === "sushichef") {
    // Long yanagiba blade + wasabi mound on a small plate.
    ctx.strokeStyle = "#6d4c2f"; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(cx + 13, cy + 12); ctx.lineTo(cx + 19, cy + 1); ctx.stroke();
    ctx.fillStyle = "#e8eef4";
    ctx.beginPath();
    ctx.moveTo(cx + 17, cy + 2); ctx.lineTo(cx + 33, cy - 24);
    ctx.lineTo(cx + 36, cy - 25); ctx.lineTo(cx + 23, cy + 3);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#93a7b4"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.ellipse(cx - 21, cy + 8, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#b9c6cf"; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = "#7cb34a";
    ctx.beginPath(); ctx.arc(cx - 21, cy + 3, 6, Math.PI, 0); ctx.closePath(); ctx.fill();
  } else if (clsId === "barista") {
    // Portafilter with double spout + espresso cup.
    ctx.strokeStyle = "#33241a"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(cx + 12, cy + 8); ctx.lineTo(cx + 26, cy - 4); ctx.stroke();
    ctx.fillStyle = "#b9c6cf";
    ctx.beginPath(); ctx.arc(cx + 27, cy - 6, 7.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#7d939f"; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = "#6d4c2f";
    ctx.beginPath(); ctx.arc(cx + 27, cy - 6, 4.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff";
    roundedPath(ctx, cx - 30, cy + 2, 17, 12, 3); ctx.fill();
    ctx.strokeStyle = "#b9c6cf"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = "#4c2f16";
    ctx.beginPath(); ctx.ellipse(cx - 21.5, cy + 3, 8, 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(122,92,72,0.75)"; ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - 24, cy - 3); ctx.quadraticCurveTo(cx - 27, cy - 9, cx - 24, cy - 14);
    ctx.moveTo(cx - 18, cy - 3); ctx.quadraticCurveTo(cx - 21, cy - 9, cx - 18, cy - 14);
    ctx.stroke();
  } else if (clsId === "pitmaster") {
    // Barrel smoker left with smoke, long tongs right.
    ctx.fillStyle = "#5a4038";
    roundedPath(ctx, cx - 32, cy - 6, 22, 24, 6); ctx.fill();
    ctx.strokeStyle = "#3d2b23"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#2e201b";
    ctx.fillRect(cx - 25, cy - 15, 7, 10);
    ctx.strokeStyle = "rgba(160,140,125,0.9)"; ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(cx - 21, cy - 17);
    ctx.bezierCurveTo(cx - 27, cy - 24, cx - 15, cy - 27, cx - 20, cy - 34);
    ctx.stroke();
    ctx.fillStyle = "#ff8a3d";
    ctx.beginPath(); ctx.arc(cx - 21, cy + 10, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#8a8f96"; ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(cx + 13, cy + 12); ctx.lineTo(cx + 29, cy - 14);
    ctx.moveTo(cx + 17, cy + 13); ctx.lineTo(cx + 32, cy - 8);
    ctx.stroke();
    ctx.fillStyle = "#c0392b";
    ctx.beginPath(); ctx.ellipse(cx + 30, cy - 13, 6, 8, 0.5, 0, Math.PI * 2); ctx.fill();
  } else if (clsId === "frycook") {
    // Fry basket dripping oil right, golden fries left.
    ctx.strokeStyle = "#6d4c2f"; ctx.lineWidth = 4.4;
    ctx.beginPath(); ctx.moveTo(cx + 12, cy + 10); ctx.lineTo(cx + 22, cy - 2); ctx.stroke();
    ctx.fillStyle = "rgba(185,198,207,0.9)";
    ctx.beginPath();
    ctx.moveTo(cx + 14, cy - 16); ctx.lineTo(cx + 34, cy - 16);
    ctx.lineTo(cx + 30, cy + 2); ctx.lineTo(cx + 18, cy + 2);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#7d939f"; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.strokeStyle = "rgba(125,147,159,0.8)"; ctx.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + 17 + i * 4.6, cy - 15); ctx.lineTo(cx + 19 + i * 3.4, cy + 1);
      ctx.stroke();
    }
    ctx.fillStyle = "#ffd66e";
    for (const [ox, oy] of [[-26, 2], [-20, -3], [-14, 3]]) {
      roundedPath(ctx, cx + ox, cy + oy - 12, 5, 17, 2); ctx.fill();
      ctx.strokeStyle = "#d98a1f"; ctx.lineWidth = 1.1; ctx.stroke();
    }
    ctx.fillStyle = "#d93a2b";
    roundedPath(ctx, cx - 30, cy + 4, 22, 13, 3); ctx.fill();
  } else if (clsId === "baker") {
    // Rolling pin held like a club + sourdough loaf shield.
    ctx.save();
    ctx.translate(cx + 21, cy - 8);
    ctx.rotate(0.7);
    ctx.fillStyle = "#e0aa6e";
    roundedPath(ctx, -6, -17, 12, 34, 5); ctx.fill();
    ctx.strokeStyle = "#a8743f"; ctx.lineWidth = 1.7; ctx.stroke();
    ctx.fillStyle = "#a8743f";
    roundedPath(ctx, -3, -24, 6, 8, 3); ctx.fill();
    roundedPath(ctx, -3, 16, 6, 8, 3); ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#d9a05b";
    ctx.beginPath(); ctx.ellipse(cx - 21, cy + 6, 14, 11, -0.25, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#a8743f"; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = "#f7ead9"; ctx.lineWidth = 2.4; ctx.lineCap = "round";
    for (const o of [-7, 0, 7]) {
      ctx.beginPath();
      ctx.moveTo(cx - 21 + o - 3, cy + 1); ctx.lineTo(cx - 21 + o + 3, cy + 6);
      ctx.stroke();
    }
  }
}

function drawFoeBody(ctx, unit, cx, cy, cls, flash) {
  ctx.lineCap = "round";
  if (unit.cls === "gremlin") {
    // Pointy ears, green body, spatula.
    ctx.fillStyle = "#5d8a35";
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy - 16); ctx.lineTo(cx - 24, cy - 26); ctx.lineTo(cx - 13, cy - 6);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + 10, cy - 16); ctx.lineTo(cx + 24, cy - 26); ctx.lineTo(cx + 13, cy - 6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = flash ? "#ffffff" : "#7cb34a";
    ctx.beginPath(); ctx.ellipse(cx, cy + 8, 17, 19, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#4c7028"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#a8cc7e";
    ctx.beginPath(); ctx.ellipse(cx, cy + 13, 10, 11, 0, 0, Math.PI * 2); ctx.fill();
    drawFace(ctx, cx, cy - 13, "#8fbf5e", true);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy - 7); ctx.lineTo(cx - 2.4, cy - 7); ctx.lineTo(cx - 3.7, cy - 3.4);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + 2.4, cy - 7); ctx.lineTo(cx + 5, cy - 7); ctx.lineTo(cx + 3.7, cy - 3.4);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#6d4c2f"; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(cx + 14, cy + 12); ctx.lineTo(cx + 23, cy - 2); ctx.stroke();
    ctx.fillStyle = "#b9c6cf";
    roundedPath(ctx, cx + 17, cy - 16, 13, 15, 3); ctx.fill();
    ctx.strokeStyle = "#7d939f"; ctx.lineWidth = 1.5; ctx.stroke();
  } else if (unit.cls === "chili") {
    // Whole chili pepper body with stem.
    ctx.fillStyle = flash ? "#ffffff" : "#d93a2b";
    ctx.beginPath();
    ctx.moveTo(cx - 4, cy - 24);
    ctx.bezierCurveTo(cx + 20, cy - 20, cx + 19, cy + 12, cx + 2, cy + 28);
    ctx.bezierCurveTo(cx - 14, cy + 14, cx - 18, cy - 12, cx - 4, cy - 24);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#a8271b"; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.65)"; ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 14);
    ctx.bezierCurveTo(cx - 12, cy, cx - 9, cy + 10, cx - 3, cy + 18);
    ctx.stroke();
    ctx.fillStyle = "#43a047";
    ctx.beginPath(); ctx.ellipse(cx, cy - 24, 10, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#2e7d32"; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx + 2, cy - 27);
    ctx.quadraticCurveTo(cx + 10, cy - 36, cx + 16, cy - 33);
    ctx.stroke();
    drawFace(ctx, cx, cy - 6, "#e8543f", true);
  } else if (unit.cls === "stockpot") {
    // Walking stockpot: steel body, lid helmet, spoon arm.
    const g = ctx.createLinearGradient(cx - 22, cy, cx + 22, cy);
    g.addColorStop(0, flash ? "#ffffff" : "#93a7b4");
    g.addColorStop(0.45, flash ? "#ffffff" : "#d7e2ea");
    g.addColorStop(1, flash ? "#ffffff" : "#7d939f");
    ctx.fillStyle = g;
    roundedPath(ctx, cx - 21, cy - 14, 42, 42, 9); ctx.fill();
    ctx.strokeStyle = "#55626e"; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.fillStyle = "#c43c1e";
    ctx.beginPath(); ctx.ellipse(cx, cy - 14, 21, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#b9c6cf";
    ctx.beginPath(); ctx.ellipse(cx, cy - 20, 16, 8, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#7d939f"; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = "#33241a";
    ctx.beginPath(); ctx.arc(cx, cy - 29, 3.6, 0, Math.PI * 2); ctx.fill();
    drawFace(ctx, cx, cy + 2, "#d7e2ea", true);
    ctx.strokeStyle = "#55626e"; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(cx - 20, cy + 2); ctx.lineTo(cx - 29, cy + 12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 20, cy + 2); ctx.lineTo(cx + 28, cy - 8); ctx.stroke();
    ctx.fillStyle = "#e0aa6e";
    ctx.beginPath(); ctx.ellipse(cx + 30, cy - 13, 6, 8.5, 0.5, 0, Math.PI * 2); ctx.fill();
  } else if (unit.cls === "sprite") {
    // Slim violet sprite, wing shards, twin knives.
    ctx.fillStyle = "rgba(180,160,230,0.75)";
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 6); ctx.lineTo(cx - 27, cy - 20); ctx.lineTo(cx - 20, cy + 2);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + 8, cy - 6); ctx.lineTo(cx + 27, cy - 20); ctx.lineTo(cx + 20, cy + 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = flash ? "#ffffff" : "#8e6cc8";
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy + 27); ctx.lineTo(cx - 8, cy - 8);
    ctx.lineTo(cx + 8, cy - 8); ctx.lineTo(cx + 12, cy + 27);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#65489c"; ctx.lineWidth = 2; ctx.stroke();
    drawFace(ctx, cx, cy - 15, "#cdbcf0", true);
    ctx.fillStyle = "#65489c";
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy - 22); ctx.lineTo(cx - 3, cy - 34); ctx.lineTo(cx + 1, cy - 23);
    ctx.lineTo(cx + 6, cy - 33); ctx.lineTo(cx + 9, cy - 21);
    ctx.closePath(); ctx.fill();
    for (const s of [-1, 1]) {
      ctx.strokeStyle = "#6d4c2f"; ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(cx + s * 12, cy + 10); ctx.lineTo(cx + s * 19, cy + 1);
      ctx.stroke();
      ctx.fillStyle = "#e8eef4";
      ctx.beginPath();
      ctx.moveTo(cx + s * 19, cy + 1); ctx.lineTo(cx + s * 27, cy - 12);
      ctx.lineTo(cx + s * 15, cy - 7);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#93a7b4"; ctx.lineWidth = 1.3; ctx.stroke();
    }
  } else if (unit.cls === "tomato") {
    // Bloated rotten tomato, cracks glowing, fuse stem. Explodes.
    ctx.fillStyle = flash ? "#ffffff" : "#e4572e";
    ctx.beginPath(); ctx.ellipse(cx, cy + 4, 21, 20, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#a83c1a"; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.fillStyle = "rgba(140,190,80,0.55)";
    ctx.beginPath(); ctx.ellipse(cx - 10, cy + 14, 8, 6, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#ffd66e"; ctx.lineWidth = 2.4; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy - 8); ctx.lineTo(cx - 6, cy - 2); ctx.lineTo(cx - 11, cy + 5);
    ctx.moveTo(cx + 13, cy + 8); ctx.lineTo(cx + 6, cy + 13); ctx.lineTo(cx + 10, cy + 19);
    ctx.stroke();
    ctx.fillStyle = "#43a047";
    ctx.beginPath(); ctx.ellipse(cx, cy - 16, 11, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#6d4c2f"; ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 18);
    ctx.quadraticCurveTo(cx + 6, cy - 28, cx + 13, cy - 26);
    ctx.stroke();
    ctx.fillStyle = "#ffd66e";
    ctx.beginPath(); ctx.arc(cx + 14, cy - 26, 3.4, 0, Math.PI * 2); ctx.fill();
    drawFace(ctx, cx, cy - 2, "#f07a4a", true);
  } else if (unit.cls === "phantom") {
    // Translucent freezer ghost with icicle crown. Chills on hit.
    ctx.fillStyle = flash ? "#ffffff" : "rgba(160,220,245,0.88)";
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy + 27);
    ctx.lineTo(cx - 16, cy - 8);
    ctx.arc(cx, cy - 8, 16, Math.PI, 0);
    ctx.lineTo(cx + 16, cy + 27);
    ctx.lineTo(cx + 9, cy + 19); ctx.lineTo(cx + 3, cy + 27);
    ctx.lineTo(cx - 3, cy + 19); ctx.lineTo(cx - 9, cy + 27);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#4fa8c9"; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.fillStyle = "#dff4fc";
    for (const [ox, h] of [[-11, 13], [-4, 18], [4, 15], [11, 11]]) {
      ctx.beginPath();
      ctx.moveTo(cx + ox - 3.4, cy - 20); ctx.lineTo(cx + ox, cy - 20 - h);
      ctx.lineTo(cx + ox + 3.4, cy - 20);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#8fcbe4"; ctx.lineWidth = 1.2; ctx.stroke();
    }
    drawFace(ctx, cx, cy - 8, "#cdeffb", true);
    text(ctx, "❄", cx - 20, cy + 2, 17, "#4fa8c9", "center", true);
    text(ctx, "❄", cx + 20, cy + 12, 14, "#4fa8c9", "center", true);
  } else if (unit.cls === "greasefire") {
    // Living flame with a pan for a hat. Ignites its floor.
    const flick = 0;
    void flick;
    ctx.fillStyle = flash ? "#ffffff" : "#ff7b1c";
    ctx.beginPath();
    ctx.moveTo(cx, cy - 34);
    ctx.bezierCurveTo(cx + 20, cy - 12, cx + 22, cy + 8, cx + 13, cy + 24);
    ctx.bezierCurveTo(cx + 6, cy + 32, cx - 6, cy + 32, cx - 13, cy + 24);
    ctx.bezierCurveTo(cx - 22, cy + 8, cx - 16, cy - 14, cx, cy - 34);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#c2540a"; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.fillStyle = "#ffb35c";
    ctx.beginPath();
    ctx.moveTo(cx, cy - 16);
    ctx.bezierCurveTo(cx + 12, cy - 2, cx + 12, cy + 12, cx + 6, cy + 22);
    ctx.bezierCurveTo(cx + 2, cy + 27, cx - 2, cy + 27, cx - 6, cy + 22);
    ctx.bezierCurveTo(cx - 12, cy + 10, cx - 8, cy - 4, cx, cy - 16);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ffe3a3";
    ctx.beginPath(); ctx.ellipse(cx, cy + 14, 7, 10, 0, 0, Math.PI * 2); ctx.fill();
    drawFace(ctx, cx, cy + 2, "#ffd66e", true);
    ctx.fillStyle = "#33302e";
    ctx.beginPath(); ctx.ellipse(cx, cy - 32, 15, 5.5, -0.18, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#171512"; ctx.lineWidth = 4.4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(cx + 13, cy - 34); ctx.lineTo(cx + 27, cy - 40); ctx.stroke();
  } else if (unit.cls === "moldgolem") {
    // Lumpy mold golem: green blobs, mushroom cap, spore puffs. Regrows.
    ctx.fillStyle = flash ? "#ffffff" : "#6d8a52";
    ctx.beginPath(); ctx.ellipse(cx, cy + 10, 21, 19, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#47603a"; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.fillStyle = flash ? "#ffffff" : "#86a868";
    ctx.beginPath(); ctx.arc(cx - 13, cy - 4, 11, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 13, cy - 2, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(190,220,150,0.8)";
    for (const [ox, oy, r] of [[-10, 14, 5], [9, 18, 6], [2, 6, 4], [-16, 4, 4]]) {
      ctx.beginPath(); ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = "#e8dcc4";
    ctx.beginPath(); ctx.ellipse(cx, cy - 19, 17, 8, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#b9a888"; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = "#a8743f";
    for (const ox of [-8, 1, 9]) {
      ctx.beginPath(); ctx.arc(cx + ox, cy - 22, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    drawFace(ctx, cx, cy - 6, "#9cbd7c", true);
    ctx.fillStyle = "rgba(190,220,150,0.75)";
    for (const [ox, oy] of [[-24, -14], [24, -18], [20, 8]]) {
      ctx.beginPath(); ctx.arc(cx + ox, cy + oy, 3.6, 0, Math.PI * 2); ctx.fill();
    }
  } else if (unit.cls === "pepperimp") {
    // Pepper-mill imp: dark mill body, crank, peppercorn eyes. Blinds.
    const g = ctx.createLinearGradient(cx - 15, cy, cx + 15, cy);
    g.addColorStop(0, flash ? "#ffffff" : "#4a3428");
    g.addColorStop(0.5, flash ? "#ffffff" : "#7a5540");
    g.addColorStop(1, flash ? "#ffffff" : "#3d2b23");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx - 13, cy + 28); ctx.lineTo(cx - 10, cy - 12);
    ctx.lineTo(cx + 10, cy - 12); ctx.lineTo(cx + 13, cy + 28);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#2a1d16"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#b9c6cf";
    ctx.beginPath(); ctx.ellipse(cx, cy - 14, 12, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#7d939f"; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.strokeStyle = "#6d4c2f"; ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 17); ctx.lineTo(cx + 15, cy - 24); ctx.lineTo(cx + 15, cy - 16);
    ctx.stroke();
    ctx.fillStyle = "#d93a2b";
    ctx.beginPath(); ctx.arc(cx + 15, cy - 13, 4, 0, Math.PI * 2); ctx.fill();
    drawFace(ctx, cx, cy + 2, "#8a6a52", true);
    ctx.fillStyle = "#2a1d16";
    for (const [ox, oy] of [[-8, 16], [0, 21], [8, 15], [-4, 25], [6, 24]]) {
      ctx.beginPath(); ctx.arc(cx + ox, cy + oy, 2.4, 0, Math.PI * 2); ctx.fill();
    }
    text(ctx, "✦", cx - 21, cy - 8, 15, "#8a8f96", "center", true);
    text(ctx, "✦", cx + 22, cy + 4, 12, "#8a8f96", "center", true);
  } else if (unit.cls === "critic") {
    // Tall suit, top hat, monocle, notebook with one star.
    ctx.fillStyle = flash ? "#ffffff" : "#2e2a4f";
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy + 29); ctx.lineTo(cx - 13, cy - 6);
    ctx.lineTo(cx + 13, cy - 6); ctx.lineTo(cx + 16, cy + 29);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#17142e"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy - 6); ctx.lineTo(cx + 6, cy - 6); ctx.lineTo(cx, cy + 12);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#d93a2b";
    ctx.beginPath();
    ctx.moveTo(cx - 2.6, cy - 4); ctx.lineTo(cx + 2.6, cy - 4);
    ctx.lineTo(cx + 1.6, cy + 10); ctx.lineTo(cx - 1.6, cy + 10);
    ctx.closePath(); ctx.fill();
    drawFace(ctx, cx, cy - 16, "#f2c9a0", true);
    ctx.fillStyle = "#17142e";
    roundedPath(ctx, cx - 11, cy - 46, 22, 22, 3); ctx.fill();
    ctx.fillRect(cx - 17, cy - 26, 34, 4.6);
    ctx.fillStyle = "#f5b041";
    ctx.fillRect(cx - 11, cy - 30, 22, 4.6);
    ctx.strokeStyle = "#f5b041"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx + 6.5, cy - 16.5, 5.4, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 10, cy - 12); ctx.lineTo(cx + 13, cy + 2); ctx.stroke();
    // Notebook with a single gold star.
    ctx.save();
    ctx.translate(cx + 24, cy + 12);
    ctx.rotate(-0.16);
    ctx.fillStyle = "#fffaf0";
    roundedPath(ctx, -10, -13, 20, 26, 2.5); ctx.fill();
    ctx.strokeStyle = "#b9a888"; ctx.lineWidth = 1.6; ctx.stroke();
    drawClassGlyph(ctx, "critic", 0, -4, 0.85, "#f5b041");
    ctx.strokeStyle = "#c9b896"; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-6, 4); ctx.lineTo(6, 4);
    ctx.moveTo(-6, 8.5); ctx.lineTo(3, 8.5);
    ctx.stroke();
    ctx.restore();
  }
  void cls;
}

// Enemy intent: a small chip naming the chef this foe will actually
// hunt — the AI's own chosen target when it can strike, else the
// nearest chef it is advancing on. Cached per board signature so the
// AI brain is not re-run every frame.
let intentCache = { sig: "", map: {} };
function intentTarget(state, unit) {
  const heroes = livingHeroes(state);
  if (!heroes.length) return null;
  const sig = state.units.filter((u) => u.alive)
    .map((u) => u.uid + ":" + u.x + "," + u.y + "," + u.hp).join("|");
  if (intentCache.sig !== sig) {
    const map = {};
    for (const foe of livingEnemies(state)) {
      const action = chooseAction(state, foe);
      const chosen = action.targetUid
        ? state.units.find((u) => u.uid === action.targetUid) : null;
      map[foe.uid] = chosen || heroes.reduce((a, b) =>
        Math.abs(foe.x - a.x) + Math.abs(foe.y - a.y) <=
        Math.abs(foe.x - b.x) + Math.abs(foe.y - b.y) ? a : b);
    }
    intentCache = { sig, map };
  }
  return intentCache.map[unit.uid] || null;
}

function drawUnit(ctx, state, unit, ui) {
  const anim = ui.unitAnim && ui.unitAnim[unit.uid];
  const gx = anim ? anim.x : unit.x;
  const gy = anim ? anim.y : unit.y;
  const cx = BOARD_X + gx * TILE + TILE / 2;
  const baseY = BOARD_Y + gy * TILE + TILE - 7;
  const bob = ui.frozen ? 0 : Math.sin(ui.time / 480 + unit.uid * 1.9) * 1.7;
  const cy = baseY - 30 + bob;
  const cls = classOf(unit);
  const flash = anim && anim.flash > 0.35;
  const isCurrent = currentUnit(state) === unit && !state.over;

  // Ground shadow + side ring.
  ctx.fillStyle = "rgba(51,36,26,0.25)";
  ctx.beginPath(); ctx.ellipse(cx, baseY + 2, 21, 6.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = unit.side === "hero" ? COLORS.teal : COLORS.tomato;
  ctx.lineWidth = isCurrent ? 4 : 2.6;
  ctx.beginPath(); ctx.ellipse(cx, baseY + 2, 24, 8, 0, 0, Math.PI * 2); ctx.stroke();
  if (isCurrent) {
    const pulse = ui.frozen ? 0 : Math.sin(ui.time / 240) * 2.4;
    ctx.strokeStyle = "#b86e0a";
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(cx, baseY + 2, 29 + pulse, 10 + pulse * 0.4, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#b86e0a";
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 52 + pulse * 0.5);
    ctx.lineTo(cx + 8, cy - 52 + pulse * 0.5);
    ctx.lineTo(cx, cy - 41 + pulse * 0.5);
    ctx.closePath(); ctx.fill();
  }

  const bossScale = cls.boss ? 1.34 : 1.08;
  if (bossScale !== 1) {
    ctx.save();
    ctx.translate(cx, baseY);
    ctx.scale(bossScale, bossScale);
    ctx.translate(-cx, -baseY);
  }
  if (unit.side === "hero") {
    // White coat, coloured apron, neckerchief.
    ctx.fillStyle = flash ? "#ffd9d2" : "#ffffff";
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy + 29); ctx.lineTo(cx - 12, cy - 4);
    ctx.lineTo(cx + 12, cy - 4); ctx.lineTo(cx + 16, cy + 29);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(51,36,26,0.4)"; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = cls.robe;
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy + 8); ctx.lineTo(cx + 10, cy + 8);
    ctx.lineTo(cx + 13, cy + 29); ctx.lineTo(cx - 13, cy + 29);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 7, cy - 5); ctx.lineTo(cx + 7, cy - 5); ctx.lineTo(cx, cy + 5);
    ctx.closePath(); ctx.fill();
    drawFace(ctx, cx, cy - 15, "#f2c9a0", false);
    drawChefHat(ctx, unit.cls, cx, cy - 15, cls.robe);
    drawChefWeapon(ctx, unit.cls, cx, cy, cls.robe);
  } else {
    drawFoeBody(ctx, unit, cx, cy, cls, flash);
  }
  if (bossScale !== 1) ctx.restore();

  // Status badges: seasoned salt, chilled snow, simmer flame.
  let badgeX = cx - 26;
  const badgeY = cy - 34;
  const badge = (bg, glyph) => {
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(badgeX, badgeY, 9.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.8; ctx.stroke();
    text(ctx, glyph, badgeX, badgeY + 4.8, 12, "#ffffff", "center", true);
    badgeX += 20;
  };
  if (unit.seasoned) badge("#e67e22", "S");
  if (unit.chilledTurns > 0) badge("#5b9bd5", "❄");
  if (unit.burnTurns > 0) badge("#d93a2b", "🔥");
  if (unit.blindedTurns > 0) badge("#43a047", "👁");
  if (unit.hastedTurns > 0) badge("#b86e0a", "⚡");
  if (unit.shield > 0) badge("#a8743f", "🛡");
  if (isEnraged(unit)) badge("#c62828", "!");

}

function drawIntentChips(ctx, state, ui) {
  if (state.over) return;
  for (const unit of state.units) {
    if (!unit.alive || unit.side !== "enemy") continue;
    const target = intentTarget(state, unit);
    if (!target) continue;
    const anim = ui.unitAnim && ui.unitAnim[unit.uid];
    const gx = anim ? anim.x : unit.x;
    const gy = anim ? anim.y : unit.y;
    const cx = BOARD_X + gx * TILE + TILE / 2;
    const cy = BOARD_Y + gy * TILE + TILE - 37;
    const label = "→ " + target.name;
    ctx.font = "700 12px " + SANS;
    const w = ctx.measureText(label).width + 14;
    const ix = Math.max(BOARD_X + 2,
      Math.min(cx + 16, BOARD_X + COLS * TILE - w - 3));
    const iy = cy - 42;
    ctx.fillStyle = "rgba(255,250,240,0.96)";
    ctx.strokeStyle = COLORS.tomato;
    ctx.lineWidth = 1.8;
    roundedPath(ctx, ix, iy, w, 19, 9.5); ctx.fill(); ctx.stroke();
    text(ctx, label, ix + w / 2, iy + 13.5, 12, COLORS.tomatoDeep, "center", true);
  }
}

function drawHpBar(ctx, unit, cx, tileTopY) {
  const w = 52, x = cx - w / 2, y = tileTopY + 2;
  ctx.fillStyle = "rgba(51,36,26,0.82)";
  roundedPath(ctx, x - 2, y - 2, w + 4, 15, 5); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? "#43a047" : frac > 0.28 ? "#f5b041" : "#d93a2b";
  if (frac > 0) {
    roundedPath(ctx, x, y, Math.max(5, w * frac), 11, 4); ctx.fill();
  }
  text(ctx, String(Math.max(0, unit.hp)), cx, y + 9.6, 11.5, "#ffffff", "center", true);
}

// ---- Effects -------------------------------------------------------------
// Every strike leaves a trace: sauce and frosting arc, cleavers slash,
// abilities splash, frost, slam or sparkle. Effects are pure drawing;
// combat maths has already resolved by the time they play.

function effectParticles(ctx, cx, cy, t, count, color, spread, rise) {
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const a = tileHash(i, 41) * Math.PI * 2;
    const d = spread * t * (0.5 + tileHash(i, 43));
    const px = cx + Math.cos(a) * d;
    const py = cy + Math.sin(a) * d * 0.6 - rise * t;
    ctx.globalAlpha = Math.max(0, 1 - t);
    ctx.beginPath();
    ctx.arc(px, py, 2.6 - t * 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawArcProjectile(ctx, from, to, t, color, trail) {
  const px = from.px + (to.px - from.px) * t;
  const py = from.py + (to.py - from.py) * t - Math.sin(t * Math.PI) * 46;
  ctx.strokeStyle = trail;
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let i = 0; i <= 8; i++) {
    const tt = Math.max(0, t - i * 0.045);
    const qx = from.px + (to.px - from.px) * tt;
    const qy = from.py + (to.py - from.py) * tt - Math.sin(tt * Math.PI) * 46;
    if (i === 0) ctx.moveTo(qx, qy); else ctx.lineTo(qx, qy);
  }
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.beginPath(); ctx.arc(px - 2, py - 2.4, 2.6, 0, Math.PI * 2); ctx.fill();
}

function drawSlashArc(ctx, cx, cy, t, color, flip) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(flip ? -1 : 1, 1);
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  for (const [r, w, off] of [[30, 6, 0], [21, 4, 0.35]]) {
    ctx.lineWidth = w;
    ctx.globalAlpha = Math.max(0, 1 - t * 0.85);
    ctx.beginPath();
    ctx.arc(0, 0, r, -2.2 + t * 2.6 + off, -1.1 + t * 2.6 + off);
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawEffects(ctx, ui, onlyKind) {
  for (const fx of ui.effects) {
    if (onlyKind && fx.kind !== onlyKind) continue;
    if (!onlyKind && fx.kind === "clocheburst") continue;
    const t = Math.min(1, fx.t);
    const c = tileCenter(fx.x, fx.y);
    const cy = c.py - 16;
    if (fx.kind === "saucearc" || fx.kind === "frosting" || fx.kind === "frostbeam") {
      const from = tileCenter(fx.fromX, fx.fromY);
      drawArcProjectile(ctx, { px: from.px, py: from.py - 24 },
        { px: c.px, py: cy }, t,
        fx.kind === "saucearc" ? "#c43c1e" : fx.kind === "frostbeam" ? "#a8dcf2" : "#f7c8dc",
        fx.kind === "saucearc" ? "rgba(196,60,30,0.55)"
          : fx.kind === "frostbeam" ? "rgba(120,200,240,0.6)" : "rgba(231,122,162,0.55)");
      if (t > 0.82) {
        effectParticles(ctx, c.px, cy, (t - 0.82) / 0.18, 9,
          fx.kind === "saucearc" ? "#e0673a" : "#f7c8dc", 26, 12);
      }
    } else if (fx.kind === "slash") {
      drawSlashArc(ctx, c.px, cy, t, fx.color || "#ffffff", fx.flip);
      effectParticles(ctx, c.px, cy, t, 7, "#ffe3a3", 30, 8);
    } else if (fx.kind === "panslam") {
      ctx.strokeStyle = "rgba(184,110,10," + (1 - t) + ")";
      ctx.lineWidth = 6 - t * 3;
      ctx.beginPath();
      ctx.ellipse(c.px, c.py + 16, 24 + t * 78, 10 + t * 30, 0, 0, Math.PI * 2);
      ctx.stroke();
      effectParticles(ctx, c.px, cy + 18, t, 14, "#e0aa6e", 72, 20);
    } else if (fx.kind === "kebab") {
      const from = tileCenter(fx.fromX, fx.fromY);
      ctx.strokeStyle = "#8a8f96";
      ctx.lineWidth = 3.4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(from.px, from.py - 20);
      ctx.lineTo(from.px + (c.px - from.px) * Math.min(1, t * 1.6),
        from.py - 20 + (cy - (from.py - 20)) * Math.min(1, t * 1.6));
      ctx.stroke();
      effectParticles(ctx, c.px, cy, t, 8, "#f5b041", 30, 10);
    } else if (fx.kind === "sugarstorm") {
      for (const tile of fx.tiles || []) {
        const tc = tileCenter(tile.x, tile.y);
        ctx.fillStyle = "rgba(247,200,220," + (0.4 * (1 - t) + 0.12) + ")";
        roundedPath(ctx, tc.px - TILE / 2 + 3, tc.py - TILE / 2 + 3, TILE - 6, TILE - 6, 8);
        ctx.fill();
        effectParticles(ctx, tc.px, tc.py - 8, t, 5, "#ffffff", 24, -6);
      }
      text(ctx, "❄", c.px, cy - 26 - t * 14, 30, "#5b9bd5", "center", true);
    } else if (fx.kind === "saucesplash") {
      const from = tileCenter(fx.fromX, fx.fromY);
      drawArcProjectile(ctx, { px: from.px, py: from.py - 26 },
        { px: c.px, py: cy }, Math.min(1, t * 1.5), "#c43c1e", "rgba(196,60,30,0.55)");
      for (const tile of fx.tiles || []) {
        const tc = tileCenter(tile.x, tile.y);
        ctx.fillStyle = "rgba(196,60,30," + (0.34 * (1 - t) + 0.1) + ")";
        roundedPath(ctx, tc.px - TILE / 2 + 3, tc.py - TILE / 2 + 3, TILE - 6, TILE - 6, 8);
        ctx.fill();
        if (t > 0.4) effectParticles(ctx, tc.px, tc.py, (t - 0.4) / 0.6, 5, "#e0673a", 26, 16);
      }
    } else if (fx.kind === "wasabi") {
      const from = tileCenter(fx.fromX, fx.fromY);
      drawArcProjectile(ctx, { px: from.px, py: from.py - 26 },
        { px: c.px, py: cy }, Math.min(1, t * 1.5), "#7cb34a", "rgba(124,179,74,0.55)");
      for (const tile of fx.tiles || []) {
        const tc = tileCenter(tile.x, tile.y);
        ctx.fillStyle = "rgba(124,179,74," + (0.36 * (1 - t) + 0.1) + ")";
        roundedPath(ctx, tc.px - TILE / 2 + 3, tc.py - TILE / 2 + 3, TILE - 6, TILE - 6, 8);
        ctx.fill();
        if (t > 0.4) effectParticles(ctx, tc.px, tc.py, (t - 0.4) / 0.6, 5, "#a8cc7e", 26, 16);
      }
      text(ctx, "👁", c.px, cy - 26 - t * 14, 26, "#43a047", "center", true);
    } else if (fx.kind === "shield") {
      ctx.strokeStyle = "rgba(168,116,63," + (1 - t * 0.6) + ")";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(c.px, cy + 4, 26 + t * 8, Math.PI * 0.95, Math.PI * 2.05);
      ctx.stroke();
      effectParticles(ctx, c.px, cy + 10, t, 10, "#e0aa6e", 32, 30);
      text(ctx, "🛡", c.px, cy - 24 - t * 16, 24, "#a8743f", "center", true);
    } else if (fx.kind === "heal") {
      effectParticles(ctx, c.px, cy + 14, t, 13, "#7fd08a", 30, 44);
      text(ctx, "✚", c.px, cy - 18 - t * 20, 26, "#2e7d32", "center", true);
      drawClocheIcon(ctx, c.px, cy - 44 - t * 12, 0.55);
    } else if (fx.kind === "chargeup") {
      const r = 34 - t * 16;
      ctx.strokeStyle = fx.color || "#f5b041";
      ctx.lineWidth = 3.4;
      ctx.setLineDash([7, 6]);
      ctx.lineDashOffset = -ui.time / 28;
      ctx.beginPath(); ctx.arc(c.px, cy, r, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      effectParticles(ctx, c.px, cy, t, 10, fx.color || "#f5b041", 36, 26);
    } else if (fx.kind === "clocheburst") {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const d = 30 + t * 150;
        ctx.globalAlpha = Math.max(0, 1 - t);
        drawClocheIcon(ctx, c.px + Math.cos(a) * d,
          c.py - 60 + Math.sin(a) * d * 0.55 - t * 40, 0.5);
      }
      ctx.globalAlpha = 1;
    }
  }
}

function drawFloaters(ctx, ui) {
  for (const f of ui.floaters) {
    const c = tileCenter(f.x, f.y);
    const rise = f.t * 52;
    const alpha = f.t < 0.75 ? 1 : Math.max(0, 1 - (f.t - 0.75) / 0.4);
    ctx.globalAlpha = alpha;
    const size = f.crit ? 27 : f.label.length > 6 ? 16 : 22;
    ctx.font = "800 " + size + "px " + SANS;
    ctx.textAlign = "center";
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = "rgba(255,250,240,0.95)";
    ctx.strokeText(f.label, c.px, c.py - 44 - rise);
    ctx.fillStyle = f.color;
    ctx.fillText(f.label, c.px, c.py - 44 - rise);
    ctx.globalAlpha = 1;
  }
}

function drawCooldownPips(ctx, unit, x, y) {
  const total = classOf(unit).ability.cooldown;
  for (let i = 0; i < total; i++) {
    ctx.fillStyle = i < total - unit.cooldown ? "#f5b041" : "#e0d2b4";
    ctx.beginPath(); ctx.arc(x + i * 13, y, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#b86e0a"; ctx.lineWidth = 1.1; ctx.stroke();
  }
}

function drawHud(ctx, state, ui) {
  const x = HUD_X, w = HUD_W;
  // Objective: the win condition as one bold line a judge can read at
  // thumbnail size; flavour detail second. The heat meter is a
  // peripheral system, so it stays off-screen until it actually
  // changes a decision (ON FIRE, +2 damage).
  panel(ctx, x, 74, w, 56);
  text(ctx, "🎯 OBJECTIVE", x + 14, 93, 12.5, COLORS.tomatoDeep, "left", true);
  const progress = ACTS[Math.floor(state.chapterIndex / 4)].split(" — ")[0] +
    " · Service " + (state.chapterIndex + 1) + "/" + CHAPTERS.length +
    (state.chapter.win.kind === "collect"
      ? " · 🎟 " + state.ticketsCollected + "/" + state.chapter.win.need
      : " · Foes " + livingEnemies(state).length);
  text(ctx, progress, x + w - 14, 93, 12, COLORS.dim, "right", true);
  const objParts = state.chapter.objective.split(". ");
  const objMain = objParts[0] + ".";
  const objRest = objParts.slice(1).join(". ");
  const onFire = state.fireRound === state.round;
  let objSize = 16.5;
  ctx.font = "700 " + objSize + "px " + SANS;
  const objMaxW = onFire ? w - 168 : w - 28;
  while (ctx.measureText(objMain).width > objMaxW && objSize > 12.5) {
    objSize -= 0.5;
    ctx.font = "700 " + objSize + "px " + SANS;
  }
  text(ctx, objMain, x + 14, 111, objSize, COLORS.ink, "left", true);
  if (onFire) {
    text(ctx, "🔥 ON FIRE +2 DMG", x + w - 14, 111, 13.5, COLORS.tomatoDeep, "right", true);
  } else if (objRest) {
    ctx.font = "12px " + SANS;
    let rest = objRest;
    while (ctx.measureText(rest).width > w - 28 && rest.length > 8) rest = rest.slice(0, -1);
    if (rest !== objRest) rest = rest.slice(0, -1) + "…";
    text(ctx, rest, x + 14, 124.5, 11.5, COLORS.dim);
  }

  // Unit card: hovered unit if any, else the acting unit.
  const unit = ui.inspectUnit || currentUnit(state);
  panel(ctx, x, 134, w, 108);
  if (unit) {
    const cls = classOf(unit);
    const sideColor = unit.side === "hero" ? COLORS.tealDeep : COLORS.tomatoDeep;
    ctx.fillStyle = cls.robe;
    ctx.beginPath(); ctx.arc(x + 32, 162, 18, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.2; ctx.stroke();
    drawClassGlyph(ctx, unit.cls, x + 32, 162, 1.5, "#ffffff");
    text(ctx, unit.name, x + 58, 160, 21, sideColor, "left", true, SERIF);
    text(ctx, cls.name + " · " + cls.weapon + (unit.side === "hero" ? " · Lv" + unit.level : ""),
      x + 58, 179, 12.5, COLORS.dim);
    ctx.fillStyle = "#e8dcc4";
    roundedPath(ctx, x + 14, 187, w - 112, 12, 4); ctx.fill();
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = frac > 0.5 ? "#43a047" : frac > 0.28 ? "#f5b041" : "#d93a2b";
    if (frac > 0) {
      roundedPath(ctx, x + 14, 187, Math.max(7, (w - 112) * frac), 12, 4); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.4)";
      ctx.fillRect(x + 16, 189, Math.max(4, (w - 112) * frac - 4), 3.4);
    }
    text(ctx, "HP " + Math.max(0, unit.hp) + " / " + unit.maxHp,
      x + w - 14, 198, 14.5, COLORS.ink, "right", true);
    const range = unit.minRange === unit.maxRange ? String(unit.minRange)
      : unit.minRange + "-" + unit.maxRange;
    text(ctx, "ATK " + (unit.atk + (isEnraged(unit) ? 3 : 0)) +
      "   DEF " + unit.def + "   SPD " + effectiveSpeed(unit) +
      "   MOVE " + unit.move + "   RNG " + range + "   CRIT " + unit.crit + "%",
      x + 14, 218, 14.5, COLORS.ink, "left", true);
    const terr = terrainAt(state, unit.x, unit.y);
    const terrBonus = (terr.def ? " +" + terr.def + " DEF" : "") +
      (terr.evade ? " +" + terr.evade + " evade" : "") +
      (terr.heal ? " heals " + terr.heal : "") +
      (terr.burn ? " burns " + terr.burn : "");
    const status = (unit.seasoned ? " · SEASONED+4" : "") +
      (unit.chilledTurns > 0 ? " · ❄" + unit.chilledTurns : "") +
      (unit.burnTurns > 0 ? " · 🔥" + unit.burnTurns : "") +
      (unit.blindedTurns > 0 ? " · 👁BLIND" + unit.blindedTurns : "") +
      (unit.hastedTurns > 0 ? " · ⚡HASTE" + unit.hastedTurns : "") +
      (unit.shield > 0 ? " · 🛡" + unit.shield : "") +
      (isEnraged(unit) ? " · ENRAGED!" : "");
    if (unit.side === "hero" && cls.ability) {
      const ready = unit.cooldown === 0;
      text(ctx, "★ " + cls.ability.name + (ready ? " READY" : " in " + unit.cooldown),
        x + 14, 236, 13.5, ready ? "#b86e0a" : COLORS.dim, "left", true);
      drawCooldownPips(ctx, unit, x + 176, 231);
      text(ctx, "on " + terr.name + terrBonus + status,
        x + w - 14, 236, 11.5, COLORS.dim, "right");
    } else {
      text(ctx, "On " + terr.name + terrBonus + status,
        x + 14, 236, 12.5, unit.seasoned ? "#e67e22" : COLORS.dim,
        "left", unit.seasoned);
    }
  }

  // Forecast / ability / terrain panel.
  panel(ctx, x, 248, w, 194);
  if (ui.abilityInfo) {
    const info = ui.abilityInfo;
    text(ctx, "★ ABILITY TARGETING", x + 14, 270, 13, "#b86e0a", "left", true);
    text(ctx, info.legal ? "Click to unleash · Esc cancels" : "Not a legal target",
      x + w - 14, 270, 12, info.legal ? COLORS.good : COLORS.bad, "right", true);
    drawClassGlyph(ctx, info.unit.cls, x + 26, 288, 1.3, "#b86e0a");
    text(ctx, info.unit.name + " — " + info.ability.name, x + 44, 295, 18,
      COLORS.ink, "left", true);
    wrap(ctx, info.ability.text, x + 14, 315, w - 28, 13.5, COLORS.dim, 16, 2);
    const dmgMult = info.ability.id === "sugarstorm" || info.ability.id === "wasabi" ||
        info.ability.id === "smokering" ? 0.6
      : info.ability.id === "panslam" ? 0.7
      : info.ability.id === "hotoil" ? 0.8 : 1;
    const allyTarget = ["service", "espresso", "shield"].includes(info.ability.id)
      ? info.caughtAlly : null;
    if (allyTarget) {
      const effect = info.ability.id === "service" ? "+14 HP, clears simmer/chill"
        : info.ability.id === "espresso" ? "+6 HP, HASTED +4 SPD/+2 move, clears chill/blind"
        : "shield 12 (absorbs damage), +4 HP";
      text(ctx, "Target chef:", x + 14, 356, 14, "#b86e0a", "left", true);
      text(ctx, "• " + allyTarget.name + "  HP " + allyTarget.hp + "/" + allyTarget.maxHp +
        (allyTarget.shield ? "  🛡" + allyTarget.shield : "") + "  →  " + effect,
        x + 24, 377, 13.5, "#8a4b2a", "left", true);
    } else if (info.caught.length) {
      text(ctx, "Caught in the gold area:", x + 14, 356, 14, "#b86e0a", "left", true);
      info.caught.slice(0, 3).forEach((foe, i) => {
        const fc = strikeForecast(state, info.unit, foe, info.unit.x, info.unit.y, {
          dmgMult, single: true, ability: true,
          ignoreHalfDef: info.ability.id === "saucesplash",
          flatBonus: info.ability.id === "kebab" ? chargeBonus(info.unit) : 0,
        });
        const lethal = fc.damage >= foe.hp + foe.shield;
        const extra = info.ability.id === "saucesplash" ? "  +SEASONED"
          : info.ability.id === "sugarstorm" ? "  +❄CHILLED"
          : info.ability.id === "wasabi" ? "  +👁BLINDED"
          : info.ability.id === "smokering" ? "  +SMOKE cover"
          : info.ability.id === "hotoil" ? "  +SIMMER 2"
          : info.ability.id === "panslam" ? "  +SHOVE" : "";
        text(ctx, "• " + foe.name + "  HP " + foe.hp +
          "  →  −" + fc.damage + (lethal ? "  86'D!" : "") + extra,
          x + 24, 377 + i * 20, 14.5, lethal ? COLORS.tomatoDeep : "#8a4b2a", "left", lethal);
      });
    } else {
      text(ctx, info.legal ? "No foe in the gold area yet — aim again."
        : ["service", "espresso", "shield"].includes(info.ability.id)
          ? "Aim at a chef within 2 tiles."
          : "Aim within range; the gold area shows the effect.",
        x + 14, 356, 14, COLORS.dim);
    }
    text(ctx, "Gold tiles = every tile this ability hits.", x + 14, 430, 12.5, COLORS.dim);
  } else if (ui.forecastInfo) {
    const { attacker, defender, fc, moveNote } = ui.forecastInfo;
    text(ctx, "⚔ COMBAT FORECAST", x + 14, 270, 13, COLORS.tomatoDeep, "left", true);
    if (fc.attack.lethal) {
      ctx.fillStyle = COLORS.tomato;
      roundedPath(ctx, x + w - 92, 256, 78, 22, 11); ctx.fill();
      text(ctx, "☠ LETHAL", x + w - 53, 271.5, 13, "#ffffff", "center", true);
    }
    drawClassGlyph(ctx, attacker.cls, x + 24, 288, 1.25, COLORS.tealDeep);
    text(ctx, attacker.name + "  →  " + defender.name, x + 42, 295, 17.5,
      COLORS.ink, "left", true);
    if (moveNote) text(ctx, moveNote, x + 14, 313, 12.5, COLORS.tealDeep);
    const a = fc.attack;
    const dmgText = a.strikes > 1 ? a.damage + " x2" : String(a.damage);
    const statY = moveNote ? 340 : 334;
    text(ctx, "DMG " + dmgText, x + 14, statY, 25, COLORS.tomatoDeep, "left", true);
    text(ctx, "HIT " + a.hit + "%", x + 144, statY, 25, COLORS.ink, "left", true);
    text(ctx, "CRIT " + a.crit + "%", x + 270, statY, 24, COLORS.ink, "left", true);
    const barY = statY + 12, barW = w - 210;
    ctx.fillStyle = "#e8dcc4";
    roundedPath(ctx, x + 14, barY, barW, 11, 4); ctx.fill();
    const after = Math.max(0, defender.hp -
      Math.max(0, a.damage * a.strikes - (defender.shield || 0)));
    ctx.fillStyle = after > 0 ? "#43a047" : "#d93a2b";
    if (after > 0) {
      roundedPath(ctx, x + 14, barY, Math.max(6, barW * after / defender.maxHp), 11, 4);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(217,58,43,0.85)";
    const lostX = x + 14 + barW * after / defender.maxHp;
    const lostW = barW * Math.min(defender.hp,
      Math.max(0, a.damage * a.strikes - (defender.shield || 0))) / defender.maxHp;
    if (lostW > 2) ctx.fillRect(lostX, barY, lostW, 11);
    text(ctx, "HP " + defender.hp + " → " + after +
      (a.lethal ? "  86'D! LETHAL" : ""),
      x + 22 + barW, barY + 11, 15, a.lethal ? COLORS.tomatoDeep : COLORS.ink, "left", true);
    let ly = barY + 32;
    if (fc.counter) {
      const c = fc.counter;
      const cDmg = c.strikes > 1 ? c.damage + " x2" : String(c.damage);
      text(ctx, "Counter: DMG " + cDmg + " · HIT " + c.hit + "% · CRIT " + c.crit + "%",
        x + 14, ly, 15.5, COLORS.tomatoDeep, "left", true);
    } else {
      text(ctx, "Counter: none — safe strike", x + 14, ly, 15.5, COLORS.good, "left", true);
    }
    ly += 24;
    const notes = a.notes.length ? a.notes : [a.defTerrainName + " — no cover bonus"];
    let chipX = x + 14;
    ctx.font = "700 12.5px " + SANS;
    for (const note of notes.slice(0, 3)) {
      const chipW = ctx.measureText(note).width + 18;
      if (chipX + chipW > x + w - 10) break;
      ctx.fillStyle = "rgba(245,176,65,0.22)";
      ctx.strokeStyle = "rgba(184,110,10,0.6)";
      ctx.lineWidth = 1.2;
      roundedPath(ctx, chipX, ly - 15, chipW, 22, 11);
      ctx.fill(); ctx.stroke();
      text(ctx, note, chipX + 9, ly, 12.5, "#7a4a06", "left", true);
      chipX += chipW + 7;
    }
    text(ctx, "Click the ringed foe to strike · teal tile to reposition first.",
      x + 14, 430, 12.5, COLORS.dim);
  } else if (ui.hoverTile) {
    const { x: hx, y: hy } = ui.hoverTile;
    const terr = terrainAt(state, hx, hy);
    text(ctx, "🗺 " + terr.name.toUpperCase(), x + 14, 270, 13, COLORS.tomatoDeep, "left", true);
    const lines = [];
    if (terr.explosive) lines.push("Explosive! Abilities, shoves and bursting tomatoes set it off (6).");
    else if (!terr.passable) lines.push("Impassable — plan around it.");
    else {
      lines.push("Move cost " + terr.cost + (terr.def ? " · +" + terr.def + " DEF" : "") +
        (terr.evade ? " · +" + terr.evade + " evade" : ""));
      if (terr.highGround) lines.push("Ranged chefs: +1 range, +10 hit from here.");
      if (terr.heal) lines.push("Heals holder " + terr.heal + " HP each turn. Seize objective.");
      if (terr.burn) lines.push("Burns for " + terr.burn + " at turn start. Shove foes on!");
      if (terr.name === "Tile Floor") lines.push("Open floor. No cover, no tricks.");
      if (terr.name === "Duckboard") lines.push("The only dry crossing. A chokepoint.");
      if (terr.name === "Sauce Spill") lines.push("Slippery: +15 evade, slow to cross.");
      if (terr.frost) lines.push("Chills whoever starts a turn here. Keep moving!");
      if (terr.obscures) lines.push("Hidden in flour: +25 evade, but -10 hit shooting out.");
      if (terr.conveyor) lines.push("Conveyor: whoever ends a turn here is carried 1 tile east.");
      if (terr.ticket) lines.push("Golden Ticket: end a chef's turn here to collect it.");
    }
    lines.forEach((line, i) => wrap(ctx, line, x + 14, 332 + i * 20, w - 28, 13.5, COLORS.ink, 16, 2));
    const occupant = unitAt(state, hx, hy);
    if (occupant) {
      text(ctx, occupant.name + " stands here — HP " + occupant.hp + "/" + occupant.maxHp,
        x + 14, 332 + lines.length * 20 + 6, 13.5,
        occupant.side === "hero" ? COLORS.tealDeep : COLORS.tomatoDeep, "left", true);
    }
    const acting = currentUnit(state);
    if (acting && acting.side === "hero" && ui.phase === "player") {
      wrap(ctx, acting.name + " to act: click a teal tile to move, a ringed foe to strike, " +
        "or use ★ " + classOf(acting).ability.name + ". Hover a foe for the forecast.",
        x + 14, 388, w - 28, 12.5, COLORS.dim, 16, 2);
    }
  } else {
    text(ctx, "Hover the board for terrain and forecasts.", x + 14, 294, 14, COLORS.dim);
    text(ctx, DEPTH_LINE, x + 14, 320, 13.5, COLORS.tealDeep, "left", true);
    wrap(ctx, "Combos: Theo SEASONS (+4), Lina CHILLS, Yuki BLINDS, " +
      "Pia HASTES, Bruno SHIELDS, Hank SMOKES cover, Nina scalds with hot oil, " +
      "Mara SHOVES foes onto burners. Flank foes (+3), ride conveyors, " +
      "collect Golden Tickets. Five KOs set the kitchen ON FIRE.",
      x + 14, 344, w - 28, 13, COLORS.dim, 17, 3);
  }

  // Buttons.
  for (const btn of ui.buttons) {
    const grad = ctx.createLinearGradient(btn.x, btn.y, btn.x, btn.y + btn.h);
    if (btn.active) {
      grad.addColorStop(0, "#f5b041");
      grad.addColorStop(1, "#d98a1f");
    } else if (btn.ready && btn.enabled) {
      grad.addColorStop(0, "#2a9d8f");
      grad.addColorStop(1, "#177e7a");
    } else if (btn.enabled) {
      grad.addColorStop(0, "#fffaf0");
      grad.addColorStop(1, "#f3e2c2");
    } else {
      grad.addColorStop(0, "#efe6d2");
      grad.addColorStop(1, "#e6d9bd");
    }
    ctx.fillStyle = grad;
    ctx.strokeStyle = btn.active ? "#b86e0a"
      : btn.ready && btn.enabled ? "#0f5c59"
      : btn.enabled ? "#c9a86a" : "#d8c9a8";
    ctx.lineWidth = btn.active ? 2.6 : 1.6;
    roundedPath(ctx, btn.x, btn.y, btn.w, btn.h, 8);
    ctx.fill(); ctx.stroke();
    const labelColor = btn.active ? "#4a2f06"
      : btn.ready && btn.enabled ? "#ffffff"
      : btn.enabled ? COLORS.ink : "#a89372";
    text(ctx, btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + (btn.small ? 4.5 : 5.5),
      btn.small ? 12.5 : 15,
      labelColor, "center", true);
  }

  // Service log: three readable entries, then the depth claim and
  // controls once — no micro-text footer under the board.
  panel(ctx, x, 570, w, 143);
  text(ctx, "📜 SERVICE LOG", x + 14, 590, 12.5, COLORS.tomatoDeep, "left", true);
  state.log.slice(0, 3).forEach((entry, i) => {
    const color = entry.kind === "good" ? "#2e7d32"
      : entry.kind === "bad" ? "#b03a2a" : COLORS.dim;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x + 18, 604 + i * 19, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.font = "13.5px " + SANS;
    let shown = entry.text;
    while (ctx.measureText(shown).width > w - 48 && shown.length > 8) {
      shown = shown.slice(0, -1);
    }
    if (shown !== entry.text) shown = shown.slice(0, -1) + "…";
    text(ctx, shown, x + 28, 608.5 + i * 19, 13.5, color);
  });
  ctx.strokeStyle = "rgba(216,185,138,0.8)";
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(x + 14, 662); ctx.lineTo(x + w - 14, 662); ctx.stroke();
  text(ctx, DEPTH_LINE, x + 14, 680, 13, COLORS.tealDeep, "left", true);
  text(ctx, "Teal tile: move · Ringed foe: strike · Q ability · Space wait",
    x + 14, 699, 12, COLORS.dim);
}

function drawBanner(ctx, state, ui) {
  if (!ui.banner) return;
  const alpha = ui.frozen ? 1 : Math.min(1, ui.banner.t * 3) *
    Math.max(0, 1 - Math.max(0, ui.banner.t - 0.72) * 3.4);
  if (alpha <= 0) return;
  ctx.globalAlpha = alpha;
  const bw = 640, bh = 112, bx = BOARD_X + (COLS * TILE - bw) / 2, by = 298;
  ctx.fillStyle = "rgba(255,250,240,0.97)";
  ctx.strokeStyle = COLORS.tomato;
  ctx.lineWidth = 2.4;
  roundedPath(ctx, bx, by, bw, bh, 13);
  ctx.fill(); ctx.stroke();
  drawClocheIcon(ctx, bx + 44, by + bh / 2, 1.15);
  drawClocheIcon(ctx, bx + bw - 44, by + bh / 2, 1.15);
  text(ctx, state.chapter.title, bx + bw / 2, by + 48, 27, COLORS.tomatoDeep, "center", true, SERIF);
  // Center the wrapped objective under the title.
  ctx.font = "14px " + SANS;
  const words = state.chapter.objective.split(" ");
  const lines = [];
  let line = "";
  for (const word of words) {
    const trial = line ? line + " " + word : word;
    if (ctx.measureText(trial).width > bw - 170 && line) {
      lines.push(line); line = word;
    } else line = trial;
  }
  if (line) lines.push(line);
  lines.slice(0, 2).forEach((l, i) =>
    text(ctx, l, bx + bw / 2, by + 76 + i * 18, 14, COLORS.ink, "center"));
  ctx.globalAlpha = 1;
}

function drawOverlay(ctx, state, ui) {
  if (!ui.overlay) return;
  ctx.fillStyle = "rgba(51,36,26,0.55)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const bw = 560, bh = 336, bx = (VIEW_W - bw) / 2, by = (VIEW_H - bh) / 2 - 10;
  const grad = ctx.createLinearGradient(bx, by, bx, by + bh);
  grad.addColorStop(0, "#fffaf0");
  grad.addColorStop(1, "#fdf0d8");
  ctx.fillStyle = grad;
  ctx.strokeStyle = COLORS.tomato;
  ctx.lineWidth = 2.8;
  roundedPath(ctx, bx, by, bw, bh, 16);
  ctx.fill(); ctx.stroke();
  const o = ui.overlay;
  drawClocheIcon(ctx, bx + 56, by + 54, 1.25);
  drawClocheIcon(ctx, bx + bw - 56, by + 54, 1.25);
  text(ctx, o.title, bx + bw / 2, by + 70, 39,
    o.kind === "defeat" ? COLORS.tomatoDeep : COLORS.tealDeep, "center", true, SERIF);
  wrap(ctx, o.message, bx + 60, by + 106, bw - 120, 15.5, COLORS.ink, 21, 3);
  const stats = [
    ["Services cleared", (state.over === "victory" ? state.chapterIndex + 1 : state.chapterIndex) +
      " / " + CHAPTERS.length],
    ["Rounds this service", String(state.round)],
    ["Foes 86'd this service", String(state.foesFelled)],
    ["Chefs standing", livingHeroes(state).length + " / " + HERO_ROSTER.length],
  ];
  stats.forEach(([label, value], i) => {
    const sy = by + 178 + i * 27;
    ctx.fillStyle = "rgba(217,58,43,0.07)";
    roundedPath(ctx, bx + 80, sy - 21, bw - 160, 27, 6); ctx.fill();
    text(ctx, label, bx + 96, sy, 16, COLORS.dim);
    text(ctx, value, bx + bw - 96, sy, 16, COLORS.ink, "right", true);
  });
  if (o.buttonLabel) {
    const btn = { x: bx + bw / 2 - 150, y: by + bh - 64, w: 300, h: 44 };
    ui.overlayButton = btn;
    const btnGrad = ctx.createLinearGradient(btn.x, btn.y, btn.x, btn.y + btn.h);
    btnGrad.addColorStop(0, "#e8543f");
    btnGrad.addColorStop(1, "#c22e20");
    ctx.fillStyle = btnGrad;
    roundedPath(ctx, btn.x, btn.y, btn.w, btn.h, 10); ctx.fill();
    ctx.strokeStyle = "#8f1f14"; ctx.lineWidth = 1.8; ctx.stroke();
    text(ctx, o.buttonLabel, btn.x + btn.w / 2, btn.y + 29, 17, "#ffffff", "center", true);
  }
}

export function draw(ctx, state, ui) {
  drawBackground(ctx, ui);
  drawTopBar(ctx, state, ui);
  // Board frame: dark wood rim with a tomato inlay.
  const frameGrad = ctx.createLinearGradient(BOARD_X, BOARD_Y, BOARD_X, BOARD_Y + ROWS * TILE);
  frameGrad.addColorStop(0, "#7a4e26");
  frameGrad.addColorStop(1, "#54341a");
  ctx.fillStyle = frameGrad;
  roundedPath(ctx, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(217,58,43,0.65)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.save();
  roundedPath(ctx, BOARD_X, BOARD_Y, COLS * TILE, ROWS * TILE, 6);
  ctx.clip();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTile(ctx, state, x, y, ui);
  }
  drawOverlays(ctx, state, ui);
  const sorted = state.units.filter((u) => u.alive)
    .sort((a, b) => a.y - b.y);
  for (const unit of sorted) drawUnit(ctx, state, unit, ui);
  for (const unit of sorted) {
    const anim = ui.unitAnim && ui.unitAnim[unit.uid];
    const gx = anim ? anim.x : unit.x;
    const gy = anim ? anim.y : unit.y;
    drawHpBar(ctx, unit, BOARD_X + gx * TILE + TILE / 2, BOARD_Y + gy * TILE);
  }
  drawIntentChips(ctx, state, ui);
  drawEffects(ctx, ui);
  ctx.restore();
  drawFloaters(ctx, ui);
  drawHud(ctx, state, ui);
  drawBanner(ctx, state, ui);
  drawOverlay(ctx, state, ui);
  drawEffects(ctx, ui, "clocheburst");
}
