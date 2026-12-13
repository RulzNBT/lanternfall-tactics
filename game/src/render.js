// All drawing for Lanternfall Tactics: a dusk-lit board with textured
// terrain and real elevation, big class-distinct unit silhouettes,
// combat effects (arrows, slash arcs, fireball blasts, heal glow),
// move/attack/ability overlays that never hide the board, the
// initiative queue, forecast panel with named terrain bonuses,
// battle log and end-of-chapter overlays.

import {
  VIEW_W, VIEW_H, COLS, ROWS, TILE, BOARD_X, BOARD_Y, HUD_X, HUD_W,
  COLORS, TERRAIN, classOf, tileHash,
} from "./config.js";
import { terrainAt, unitAt, currentUnit, livingHeroes, livingEnemies } from "./state.js";
import { strikeForecast } from "./combat.js";

const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "'Segoe UI', system-ui, sans-serif";
const OUTLINE = "rgba(8,14,12,0.55)";

function roundedPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function panel(ctx, x, y, w, h) {
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, "rgba(24,42,46,0.96)");
  grad.addColorStop(1, "rgba(13,26,30,0.96)");
  ctx.fillStyle = grad;
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 1.5;
  roundedPath(ctx, x, y, w, h, 9);
  ctx.fill();
  ctx.stroke();
  // Gold corner accents.
  ctx.strokeStyle = "rgba(242,193,78,0.75)";
  ctx.lineWidth = 2;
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
    id: "ability", x, y: 462, w, h: 40,
    label: ability ? "★ " + ability.name + (unit.cooldown > 0
      ? "  (ready in " + unit.cooldown + ")" : "  [Q]") : "★ Ability",
    enabled: !!(heroTurn && ability && unit.cooldown === 0),
    active: ui.abilityMode,
    ready: !!(ability && unit.cooldown === 0),
  });
  buttons.push({ id: "wait", x, y: 508, w: (w - 8) / 2, h: 36,
    label: "Wait  [Space]", enabled: !!heroTurn });
  buttons.push({ id: "undo", x: x + (w + 8) / 2, y: 508, w: (w - 8) / 2, h: 36,
    label: "Undo move", enabled: !!(heroTurn && ui.undoSnapshot) });
  buttons.push({ id: "sound", x, y: 550, w: (w - 8) / 2, h: 32,
    label: ui.muted ? "Sound: OFF [M]" : "Sound: ON [M]", enabled: true });
  buttons.push({ id: "restart", x: x + (w + 8) / 2, y: 550, w: (w - 8) / 2, h: 32,
    label: "Restart chapter", enabled: true });
  return buttons;
}

// Mini class glyph used in turn-order chips and the unit card medallion:
// sword, spear, bow, ember staff, lantern, cleaver, sac, maul, knives, crown.
function drawClassGlyph(ctx, clsId, cx, cy, s, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.2;
  ctx.lineCap = "round";
  if (clsId === "vanguard") {
    ctx.beginPath(); ctx.moveTo(-4, 5); ctx.lineTo(5, -6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6, 1); ctx.lineTo(-1, 6); ctx.stroke();
  } else if (clsId === "lancer") {
    ctx.beginPath(); ctx.moveTo(-5, 6); ctx.lineTo(4, -4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4, -4); ctx.lineTo(7, -8); ctx.lineTo(7, -2); ctx.closePath(); ctx.fill();
  } else if (clsId === "archer") {
    ctx.beginPath(); ctx.arc(0, 0, 6.5, -1.2, 1.2); ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(2.4, -6); ctx.lineTo(2.4, 6); ctx.stroke();
  } else if (clsId === "mage") {
    ctx.beginPath(); ctx.moveTo(-2, 7); ctx.lineTo(2, -3); ctx.stroke();
    ctx.beginPath(); ctx.arc(2.6, -5.4, 3, 0, Math.PI * 2); ctx.fill();
  } else if (clsId === "warden") {
    roundedPath(ctx, -3.6, -5, 7.2, 9, 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(0, -8); ctx.stroke();
  } else if (clsId === "husk") {
    ctx.beginPath(); ctx.moveTo(-4, 6); ctx.lineTo(2, -2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(2, -6); ctx.lineTo(7, -3); ctx.lineTo(3, 1); ctx.lineTo(0, -2); ctx.closePath(); ctx.fill();
  } else if (clsId === "spitter") {
    ctx.beginPath(); ctx.ellipse(0, 1, 5.4, 6.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -6.4, 2.4, 0, Math.PI * 2); ctx.fill();
  } else if (clsId === "brute") {
    ctx.beginPath(); ctx.moveTo(-4, 6); ctx.lineTo(2, -2); ctx.stroke();
    roundedPath(ctx, -1, -8, 8, 7, 1.6); ctx.fill();
  } else if (clsId === "shade") {
    ctx.beginPath(); ctx.moveTo(-6, 5); ctx.lineTo(0, -6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6, 5); ctx.lineTo(0, -6); ctx.stroke();
  } else if (clsId === "ashlord") {
    ctx.beginPath();
    ctx.moveTo(-7, 4); ctx.lineTo(-7, -4); ctx.lineTo(-3.5, 0); ctx.lineTo(0, -6);
    ctx.lineTo(3.5, 0); ctx.lineTo(7, -4); ctx.lineTo(7, 4); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawLanternIcon(ctx, cx, cy, s) {
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, 22 * s);
  glow.addColorStop(0, "rgba(255,196,86,0.55)");
  glow.addColorStop(1, "rgba(255,150,50,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, 22 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffd66e";
  roundedPath(ctx, cx - 6 * s, cy - 8 * s, 12 * s, 16 * s, 4 * s);
  ctx.fill();
  ctx.strokeStyle = "#8a5a1f";
  ctx.lineWidth = 1.6 * s;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 6 * s, cy - 2.5 * s); ctx.lineTo(cx + 6 * s, cy - 2.5 * s);
  ctx.moveTo(cx - 6 * s, cy + 3 * s); ctx.lineTo(cx + 6 * s, cy + 3 * s);
  ctx.stroke();
}

function drawBackground(ctx, ui) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, "#0c1a26");
  grad.addColorStop(0.5, "#12262b");
  grad.addColorStop(1, "#08141a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Distant ridge silhouettes and drifting lantern motes.
  ctx.fillStyle = "rgba(20,44,52,0.55)";
  ctx.beginPath();
  ctx.moveTo(0, 86);
  for (let i = 0; i <= 8; i++) {
    ctx.lineTo(i * (VIEW_W / 8), 58 + tileHash(i, 21) * 30);
  }
  ctx.lineTo(VIEW_W, 86);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 30; i++) {
    const lx = tileHash(i, 7) * VIEW_W;
    const ly = tileHash(i, 13) * 80 + (ui.frozen ? 0 : Math.sin(ui.time / 900 + i) * 2);
    ctx.fillStyle = "rgba(242,193,78," + (0.1 + tileHash(i, 3) * 0.28) + ")";
    ctx.beginPath();
    ctx.arc(lx, ly, 1.4 + tileHash(i, 5) * 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTopBar(ctx, state, ui) {
  drawLanternIcon(ctx, 34, 24, 0.95);
  text(ctx, "LANTERNFALL TACTICS", 56, 33, 26, COLORS.gold, "left", true, SERIF);
  const heroes = livingHeroes(state).length;
  const foes = livingEnemies(state).length;
  const info = state.chapter.shortTitle + "  ·  Round " + state.round +
    "  ·  Heroes " + heroes + "  ·  Foes " + foes;
  ctx.font = "700 15.5px " + SANS;
  const iw = ctx.measureText(info).width + 28;
  ctx.fillStyle = "rgba(16,32,38,0.92)";
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 1.4;
  roundedPath(ctx, VIEW_W - 24 - iw, 8, iw, 30, 8);
  ctx.fill(); ctx.stroke();
  text(ctx, info, VIEW_W - 38, 29, 15.5, COLORS.ink, "right", true);

  text(ctx, "TURN ORDER", 24, 66, 12, COLORS.dim, "left", true);
  const queueUnits = state.queue
    .map((uid) => state.units.find((u) => u.uid === uid))
    .filter((u) => u && u.alive);
  const areaX = 118, areaW = VIEW_W - 24 - areaX;
  const chipW = Math.min(104, Math.floor(areaW / Math.max(1, queueUnits.length)) - 5);
  queueUnits.forEach((unit, i) => {
    const x = areaX + i * (chipW + 5), y = 44, h = 38;
    const isCurrent = i === 0;
    const cls = classOf(unit);
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, isCurrent ? "rgba(120,88,26,0.95)" : "rgba(26,44,50,0.95)");
    grad.addColorStop(1, isCurrent ? "rgba(74,54,16,0.95)" : "rgba(15,28,34,0.95)");
    ctx.fillStyle = grad;
    ctx.strokeStyle = isCurrent ? COLORS.gold
      : unit.side === "hero" ? "#5aa2e8" : "#e05a4a";
    ctx.lineWidth = isCurrent ? 2.6 : 1.6;
    roundedPath(ctx, x, y, chipW, h, 7);
    ctx.fill(); ctx.stroke();
    // Class medallion.
    ctx.fillStyle = cls.robe;
    ctx.beginPath(); ctx.arc(x + 14, y + 15, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = cls.trim;
    ctx.lineWidth = 1.6; ctx.stroke();
    drawClassGlyph(ctx, unit.cls, x + 14, y + 15, 0.85, "#ffffff");
    const label = unit.side === "hero" ? unit.name
      : unit.name.replace("The ", "").replace("Cinder ", "")
        .replace("Ash ", "").replace("Smoke ", "");
    ctx.font = "700 12px " + SANS;
    let shown = label;
    while (ctx.measureText(shown).width > chipW - 30 && shown.length > 3) {
      shown = shown.slice(0, -1);
    }
    text(ctx, shown, x + 27, y + 19, 12, isCurrent ? "#ffe9b0" : COLORS.ink, "left", true);
    const bw = chipW - 12;
    ctx.fillStyle = "#1c2a30";
    roundedPath(ctx, x + 6, y + 27, bw, 5.5, 2.5); ctx.fill();
    ctx.fillStyle = unit.hp / unit.maxHp > 0.35 ? COLORS.good : COLORS.bad;
    if (unit.hp > 0) {
      roundedPath(ctx, x + 6, y + 27, Math.max(4, bw * unit.hp / unit.maxHp), 5.5, 2.5);
      ctx.fill();
    }
  });
}

// ---- Terrain -----------------------------------------------------------
// Each tile is painted with its own gradient, texture detail and props
// so the board reads as a place, not a checkerboard. Hills and walls
// get a lit top face and a shadowed front face for real elevation.

function tileBaseGradient(ctx, px, py, top, bottom) {
  const grad = ctx.createLinearGradient(px, py, px + TILE * 0.4, py + TILE);
  grad.addColorStop(0, top);
  grad.addColorStop(1, bottom);
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, TILE, TILE);
}

function drawGrassTufts(ctx, px, py, x, y, count, tone) {
  ctx.strokeStyle = tone;
  ctx.lineWidth = 1.5;
  ctx.lineCap = "round";
  for (let i = 0; i < count; i++) {
    const gx = px + 8 + tileHash(x * 5 + i, y * 3) * 52;
    const gy = py + 16 + tileHash(x * 3, y * 5 + i) * 44;
    for (const lean of [-3.4, 0, 3.4]) {
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.quadraticCurveTo(gx + lean * 0.4, gy - 5, gx + lean, gy - 8.5);
      ctx.stroke();
    }
  }
}

function drawPineTree(ctx, tx, ty, s, toneA, toneB) {
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.beginPath();
  ctx.ellipse(tx + 3 * s, ty + 2 * s, 15 * s, 4.6 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#4a3520";
  ctx.fillRect(tx - 2.6 * s, ty - 8 * s, 5.2 * s, 10 * s);
  for (let layer = 0; layer < 4; layer++) {
    const wHalf = (19 - layer * 4.2) * s;
    const ly = ty - 6 * s - layer * 10.5 * s;
    ctx.fillStyle = layer % 2 ? toneA : toneB;
    ctx.beginPath();
    ctx.moveTo(tx - wHalf, ly);
    ctx.quadraticCurveTo(tx - wHalf * 0.4, ly - 5 * s, tx, ly - 16 * s);
    ctx.quadraticCurveTo(tx + wHalf * 0.4, ly - 5 * s, tx + wHalf, ly);
    ctx.quadraticCurveTo(tx, ly + 4.5 * s, tx - wHalf, ly);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(6,18,12,0.35)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,220,150,0.5)";
  ctx.beginPath(); ctx.arc(tx, ty - 46 * s, 1.8 * s, 0, Math.PI * 2); ctx.fill();
}

function drawTile(ctx, state, x, y, ui) {
  const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
  const ch = state.terrain[y][x];
  const h = tileHash(x, y);
  const checker = (x + y) % 2 === 0;

  if (ch === "~") {
    tileBaseGradient(ctx, px, py, "#27637e", "#173f57");
    // Sandy banks where water meets land.
    ctx.fillStyle = "rgba(214,192,140,0.5)";
    if (x > 0 && state.terrain[y][x - 1] !== "~") ctx.fillRect(px, py, 5, TILE);
    if (x < COLS - 1 && state.terrain[y][x + 1] !== "~") ctx.fillRect(px + TILE - 5, py, 5, TILE);
    ctx.strokeStyle = "rgba(190,232,250,0.6)";
    ctx.lineWidth = 2.1;
    ctx.lineCap = "round";
    for (let row = 0; row < 3; row++) {
      const wy = py + 15 + row * 19;
      const phase = ui.frozen ? 1.2 : ui.time / 460;
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) {
        const wx = px + 7 + i * 13.5;
        const off = Math.sin(phase + i * 1.5 + row * 2.1 + x * 1.3) * 2.6;
        if (i === 0) ctx.moveTo(wx, wy + off);
        else ctx.lineTo(wx, wy + off);
      }
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    for (let i = 0; i < 3; i++) {
      const sx = px + 10 + tileHash(x * 7 + i, y) * 48;
      const sy = py + 10 + tileHash(x, y * 7 + i) * 48;
      ctx.beginPath(); ctx.arc(sx, sy, 1.5, 0, Math.PI * 2); ctx.fill();
    }
  } else if (ch === "=") {
    tileBaseGradient(ctx, px, py, "#27637e", "#173f57");
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.fillRect(px + 3, py + 14, TILE - 2, TILE - 18);
    // Plank deck with grain, side rails and posts.
    for (let i = 0; i < 4; i++) {
      const plankX = px + 2 + i * 16.5;
      ctx.fillStyle = i % 2 ? "#96703f" : "#a67c46";
      ctx.fillRect(plankX, py + 9, 15, TILE - 18);
      ctx.strokeStyle = "rgba(70,48,22,0.55)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(plankX + 4 + h * 6, py + 12);
      ctx.lineTo(plankX + 4 + h * 6, py + TILE - 12);
      ctx.stroke();
    }
    ctx.fillStyle = "#6e5230";
    ctx.fillRect(px + 1, py + 6, TILE - 2, 6);
    ctx.fillRect(px + 1, py + TILE - 12, TILE - 2, 6);
    ctx.fillStyle = "#543e22";
    for (const postX of [px + 4, px + TILE - 10]) {
      for (const postY of [py + 3, py + TILE - 13]) {
        roundedPath(ctx, postX, postY, 7, 10, 2); ctx.fill();
      }
    }
    ctx.strokeStyle = "rgba(190,232,250,0.45)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(px + 4, py + TILE - 4);
    ctx.quadraticCurveTo(px + 34, py + TILE - 9, px + TILE - 4, py + TILE - 4);
    ctx.stroke();
  } else if (ch === "#") {
    tileBaseGradient(ctx, px, py, checker ? "#4c5a40" : "#52634a", "#3c4a34");
    drawGrassTufts(ctx, px, py, x, y, 2, "rgba(160,190,120,0.4)");
    // Ruin wall block: lit top, shadowed front, moss and rubble.
    ctx.fillStyle = "rgba(0,0,0,0.32)";
    ctx.beginPath(); ctx.ellipse(px + 36, py + 62, 30, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#7a766e";
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 20); ctx.lineTo(px + 16, py + 9);
    ctx.lineTo(px + 60, py + 9); ctx.lineTo(px + 60, py + 20);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#5d5a54";
    ctx.fillRect(px + 8, py + 20, 52, 40);
    ctx.fillStyle = "#4c4a46";
    ctx.fillRect(px + 8, py + 20, 10, 40);
    ctx.strokeStyle = "rgba(28,26,24,0.65)";
    ctx.lineWidth = 1.6;
    for (let row = 0; row < 3; row++) {
      const by = py + 20 + row * 13.3;
      ctx.beginPath(); ctx.moveTo(px + 8, by + 13.3); ctx.lineTo(px + 60, by + 13.3); ctx.stroke();
      for (let col = 0; col < 3; col++) {
        const bx = px + 8 + ((col + (row % 2) * 0.5) * 52) / 3;
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by + 13.3); ctx.stroke();
      }
    }
    ctx.fillStyle = "rgba(120,170,90,0.55)";
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(px + 14 + tileHash(x + i * 3, y) * 40, py + 12 + tileHash(x, y + i) * 6,
        6, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#6a665e";
    for (const [rx, ry, rs] of [[12, 62, 5], [54, 63, 6.5], [34, 64, 4]]) {
      ctx.beginPath(); ctx.arc(px + rx, py + ry, rs, Math.PI, 0); ctx.fill();
    }
  } else if (ch === "F") {
    tileBaseGradient(ctx, px, py, "#7a6434", "#5c4a26");
    const glow = ctx.createRadialGradient(px + 34, py + 32, 4, px + 34, py + 32, 58);
    glow.addColorStop(0, "rgba(255,214,110,0.6)");
    glow.addColorStop(1, "rgba(255,214,110,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(px - 14, py - 14, TILE + 28, TILE + 28);
    // Stone platform with gold inlay ring.
    ctx.fillStyle = "#8a7a52";
    roundedPath(ctx, px + 6, py + 8, TILE - 12, TILE - 14, 6); ctx.fill();
    ctx.strokeStyle = "#57482a"; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = "rgba(255,214,110,0.85)";
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(px + 34, py + 40, 23, 12, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "rgba(87,72,42,0.6)";
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(px + 6, py + 28); ctx.lineTo(px + TILE - 6, py + 28); ctx.stroke();
    // Great lantern on its post, corner-placed so the holder reads.
    ctx.strokeStyle = "#3a2c14";
    ctx.lineWidth = 4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(px + 57, py + 60); ctx.lineTo(px + 57, py + 24); ctx.stroke();
    drawLanternIcon(ctx, px + 57, py + 16, 1.05);
    // Banner.
    ctx.fillStyle = "#b8433a";
    ctx.beginPath();
    ctx.moveTo(px + 10, py + 8); ctx.lineTo(px + 22, py + 8);
    ctx.lineTo(px + 22, py + 26); ctx.lineTo(px + 16, py + 21); ctx.lineTo(px + 10, py + 26);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#3a2c14"; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(px + 9, py + 6); ctx.lineTo(px + 23, py + 6); ctx.stroke();
  } else if (ch === "e") {
    tileBaseGradient(ctx, px, py, "#45302a", "#2c1d18");
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(px + 12 + tileHash(x * 3 + i, y) * 44, py + 12 + tileHash(x, y * 3 + i) * 44,
        9, 5, h * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    const pulse = ui.frozen ? 0.85 : 0.65 + 0.35 * Math.sin(ui.time / 320 + x * 1.7 + y);
    ctx.strokeStyle = "rgba(255,122,40," + pulse + ")";
    ctx.lineWidth = 2.1; ctx.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      const sx = px + 8 + tileHash(x + i * 7, y) * 16;
      const sy = py + 15 + i * 18;
      ctx.beginPath();
      ctx.moveTo(sx, sy); ctx.lineTo(sx + 17, sy + 7); ctx.lineTo(sx + 32, sy + 1);
      ctx.lineTo(sx + 46, sy + 8);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(255,196,86," + pulse + ")";
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(px + 14 + tileHash(x * 9 + i, y * 2) * 40,
        py + 12 + tileHash(x * 2, y * 9 + i) * 44, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (ch === "^") {
    tileBaseGradient(ctx, px, py, checker ? "#5d6e3e" : "#64784a", "#47552f");
    // Raised plateau: cliff face along the south edge, lit top.
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.beginPath(); ctx.ellipse(px + 36, py + 63, 29, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#6b5a3e";
    ctx.beginPath();
    ctx.moveTo(px + 9, py + 48); ctx.lineTo(px + 59, py + 48);
    ctx.lineTo(px + 54, py + 62); ctx.lineTo(px + 14, py + 62);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(50,38,22,0.6)"; ctx.lineWidth = 1.4;
    for (const lx of [20, 34, 48]) {
      ctx.beginPath(); ctx.moveTo(px + lx, py + 49); ctx.lineTo(px + lx - 2, py + 61); ctx.stroke();
    }
    const topGrad = ctx.createLinearGradient(px, py + 8, px, py + 50);
    topGrad.addColorStop(0, "#93a45e");
    topGrad.addColorStop(1, "#75854c");
    ctx.fillStyle = topGrad;
    ctx.beginPath();
    ctx.moveTo(px + 9, py + 48); ctx.lineTo(px + 20, py + 16);
    ctx.quadraticCurveTo(px + 34, py + 7, px + 48, py + 16);
    ctx.lineTo(px + 59, py + 48);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(40,52,26,0.5)"; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = "rgba(255,246,214,0.85)";
    ctx.beginPath();
    ctx.moveTo(px + 27, py + 18); ctx.lineTo(px + 34, py + 10); ctx.lineTo(px + 41, py + 18);
    ctx.lineTo(px + 34, py + 22); ctx.closePath(); ctx.fill();
    drawGrassTufts(ctx, px + 6, py - 6, x, y, 2, "rgba(220,235,170,0.55)");
    ctx.fillStyle = "#8a8d84";
    ctx.beginPath(); ctx.arc(px + 52, py + 42, 5, Math.PI, 0); ctx.fill();
  } else if (ch === "T") {
    tileBaseGradient(ctx, px, py, checker ? "#33513a" : "#38573f", "#243d2b");
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.beginPath(); ctx.ellipse(px + 34, py + 56, 28, 9, 0, 0, Math.PI * 2); ctx.fill();
    drawGrassTufts(ctx, px, py, x, y, 2, "rgba(150,200,130,0.4)");
    drawPineTree(ctx, px + 18, py + 54, 1.12, "#1d4230", "#2a5c40");
    drawPineTree(ctx, px + 49, py + 50, 0.98, "#224c36", "#31684a");
    drawPineTree(ctx, px + 34, py + 64, 0.8, "#1d4230", "#31684a");
  } else {
    // Meadow: layered greens, worn earth patches, tufts, flowers, stones.
    tileBaseGradient(ctx, px, py, checker ? "#527a42" : "#5a8448", checker ? "#40603a" : "#47683e");
    ctx.fillStyle = "rgba(255,255,230," + (0.03 + h * 0.05) + ")";
    ctx.beginPath();
    ctx.ellipse(px + 16 + h * 36, py + 18 + tileHash(y, x) * 32, 19, 10, h * 3, 0, Math.PI * 2);
    ctx.fill();
    if (h > 0.62) {
      ctx.fillStyle = "rgba(150,124,84,0.4)";
      ctx.beginPath();
      ctx.ellipse(px + 14 + tileHash(y * 3, x) * 40, py + 40 + h * 16, 13, 6, h * 2, 0, Math.PI * 2);
      ctx.fill();
    }
    drawGrassTufts(ctx, px, py, x, y, 3, "rgba(150,196,116,0.42)");
    if (h > 0.45) {
      for (let i = 0; i < 3; i++) {
        const fx = px + 10 + tileHash(x * 11 + i, y * 4) * 48;
        const fy = py + 12 + tileHash(x * 4, y * 11 + i) * 44;
        ctx.fillStyle = i % 2 ? "#f2d06e" : "#e8e4f2";
        for (let p = 0; p < 4; p++) {
          ctx.beginPath();
          ctx.arc(fx + Math.cos(p * 1.57) * 2.4, fy + Math.sin(p * 1.57) * 2.4, 1.9, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "#c98f1f";
        ctx.beginPath(); ctx.arc(fx, fy, 1.4, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (h < 0.3) {
      ctx.fillStyle = "#7d8078";
      ctx.beginPath(); ctx.arc(px + 12 + h * 90, py + 54, 4.6, Math.PI, 0); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.25)";
      ctx.beginPath(); ctx.arc(px + 10 + h * 90, py + 51, 2.4, Math.PI, 0); ctx.fill();
    }
  }

  ctx.strokeStyle = "rgba(8,18,14,0.4)";
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// Warm light pools under lantern-bearers and ember tiles, cool shade at
// the board edges: the dusk mood without hiding a single tile.
function drawBoardLighting(ctx, state, ui) {
  for (const unit of state.units) {
    if (!unit.alive) continue;
    if (unit.cls !== "warden" && unit.cls !== "mage" && unit.cls !== "ashlord") continue;
    const c = tileCenter(unit.x, unit.y);
    const warm = unit.side === "hero" ? "255,205,105" : "255,120,60";
    const glow = ctx.createRadialGradient(c.px, c.py, 6, c.px, c.py, 92);
    glow.addColorStop(0, "rgba(" + warm + ",0.30)");
    glow.addColorStop(1, "rgba(" + warm + ",0)");
    ctx.fillStyle = glow;
    ctx.fillRect(c.px - 92, c.py - 92, 184, 184);
  }
  const bw = COLS * TILE, bh = ROWS * TILE;
  const vig = ctx.createRadialGradient(
    BOARD_X + bw / 2, BOARD_Y + bh / 2, bh * 0.42,
    BOARD_X + bw / 2, BOARD_Y + bh / 2, bw * 0.72);
  vig.addColorStop(0, "rgba(4,10,16,0)");
  vig.addColorStop(1, "rgba(4,10,16,0.34)");
  ctx.fillStyle = vig;
  ctx.fillRect(BOARD_X, BOARD_Y, bw, bh);
}

function cornerBrackets(ctx, px, py, inset, len, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  for (const [cx, cy, dx, dy] of [
      [px + inset, py + inset, 1, 1], [px + TILE - inset, py + inset, -1, 1],
      [px + inset, py + TILE - inset, 1, -1], [px + TILE - inset, py + TILE - inset, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * len, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * len);
    ctx.stroke();
  }
}

function drawOverlays(ctx, state, ui) {
  const unit = currentUnit(state);
  const heroTurn = unit && unit.side === "hero" && ui.phase === "player" && !state.over;
  if (heroTurn && ui.reachable && !unit.hasMoved && !ui.abilityMode) {
    for (const tile of ui.reachable.values()) {
      if (tile.occupied) continue;
      if (tile.x === unit.x && tile.y === unit.y) continue;
      const px = BOARD_X + tile.x * TILE, py = BOARD_Y + tile.y * TILE;
      ctx.fillStyle = "rgba(86,156,255,0.15)";
      roundedPath(ctx, px + 3, py + 3, TILE - 6, TILE - 6, 7); ctx.fill();
      ctx.strokeStyle = "rgba(150,198,255,0.75)";
      ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = "rgba(200,226,255,0.9)";
      ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 3.4, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (heroTurn && ui.attackTiles && !ui.abilityMode) {
    for (const tile of ui.attackTiles) {
      const px = BOARD_X + tile.x * TILE, py = BOARD_Y + tile.y * TILE;
      ctx.fillStyle = "rgba(255,84,70,0.10)";
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      cornerBrackets(ctx, px, py, 4, 11, "rgba(255,130,115,0.85)", 2.2);
    }
  }
  if (heroTurn && ui.abilityMode && ui.abilityTiles) {
    const pulse = ui.frozen ? 0.34 : 0.28 + 0.1 * Math.sin(ui.time / 240);
    for (const tile of ui.abilityTiles) {
      const px = BOARD_X + tile.x * TILE, py = BOARD_Y + tile.y * TILE;
      ctx.fillStyle = "rgba(242,193,78," + pulse + ")";
      roundedPath(ctx, px + 2, py + 2, TILE - 4, TILE - 4, 7); ctx.fill();
      ctx.strokeStyle = "rgba(255,222,130,0.95)";
      ctx.lineWidth = 2.4; ctx.stroke();
    }
  }
  // Path preview: chevrons marching along the route.
  if (ui.pathPreview && ui.pathPreview.length > 1) {
    ctx.strokeStyle = "rgba(255,233,176,0.95)";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.setLineDash([2, 10]);
    ctx.beginPath();
    ui.pathPreview.forEach((tile, i) => {
      const c = tileCenter(tile.x, tile.y);
      if (i === 0) ctx.moveTo(c.px, c.py);
      else ctx.lineTo(c.px, c.py);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    const end = ui.pathPreview[ui.pathPreview.length - 1];
    const ec = tileCenter(end.x, end.y);
    ctx.strokeStyle = "#ffe9b0";
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(ec.px, ec.py, 13, 0, Math.PI * 2); ctx.stroke();
  }
  // Target reticles on foes that can be struck this turn.
  if (heroTurn && ui.hittable) {
    for (const foe of ui.hittable) {
      const px = BOARD_X + foe.x * TILE, py = BOARD_Y + foe.y * TILE;
      cornerBrackets(ctx, px, py, 2, 15, "#ff5a4a", 3.2);
      const c = tileCenter(foe.x, foe.y);
      ctx.strokeStyle = "rgba(255,90,74,0.9)";
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(c.px, c.py + 24, 27, 9, 0, 0, Math.PI * 2); ctx.stroke();
    }
  }
  if (ui.cursor && ui.phase === "player") {
    const px = BOARD_X + ui.cursor.x * TILE, py = BOARD_Y + ui.cursor.y * TILE;
    cornerBrackets(ctx, px, py, 3, 14, "rgba(255,233,176,0.95)", 2.8);
  }
}

// ---- Units -------------------------------------------------------------
// Big silhouettes first: shield-and-sword, pennant spear, longbow,
// ember staff, lantern mace against cleaver, ember sac, slag maul,
// twin knives and the crowned Ashlord. Team ring, shadow, HP bar with
// number, burn badge and ability cooldown pips on every unit.

function drawHpBar(ctx, unit, cx, tileTopY) {
  const barW = 44, barX = cx - 33, barY = tileTopY + 3;
  ctx.fillStyle = "rgba(6,12,14,0.82)";
  roundedPath(ctx, barX - 2.5, barY - 2.5, barW + 27, 14.5, 5); ctx.fill();
  ctx.strokeStyle = unit.side === "hero" ? "rgba(90,162,232,0.8)" : "rgba(224,90,74,0.8)";
  ctx.lineWidth = 1.3; ctx.stroke();
  ctx.fillStyle = "#22303a";
  roundedPath(ctx, barX, barY, barW, 8, 3); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? "#69c86e" : frac > 0.28 ? "#e8b64a" : "#e05a4a";
  if (frac > 0) {
    roundedPath(ctx, barX, barY, Math.max(5, barW * frac), 8, 3); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.fillRect(barX + 1, barY + 1, Math.max(3, barW * frac - 2), 2.6);
  }
  text(ctx, String(Math.max(0, unit.hp)), barX + barW + 4.5, barY + 9, 12.5,
    "#ffffff", "left", true);
  if (unit.burnTurns > 0) {
    // Flame badge with remaining burn turns.
    const fx = cx + 27, fy = tileTopY + 24;
    ctx.fillStyle = "#ff7a28";
    ctx.beginPath();
    ctx.moveTo(fx, fy - 9);
    ctx.quadraticCurveTo(fx + 7, fy - 1, fx + 5, fy + 5);
    ctx.quadraticCurveTo(fx, fy + 9, fx - 5, fy + 5);
    ctx.quadraticCurveTo(fx - 7, fy - 1, fx, fy - 9);
    ctx.fill();
    ctx.fillStyle = "#ffd66e";
    ctx.beginPath(); ctx.arc(fx, fy + 3.4, 2.8, 0, Math.PI * 2); ctx.fill();
    text(ctx, String(unit.burnTurns), fx + 9, fy + 5, 11.5, "#ffb35c", "left", true);
  }
  if (unit.side === "hero" && classOf(unit).ability) {
    if (unit.cooldown === 0) {
      ctx.fillStyle = COLORS.gold;
      ctx.strokeStyle = "rgba(90,60,10,0.8)";
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(cx - 27, tileTopY + 23, 7.5, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      text(ctx, "★", cx - 27, tileTopY + 27.5, 11, "#4a3408", "center", true);
    } else {
      for (let i = 0; i < unit.cooldown; i++) {
        ctx.fillStyle = "rgba(20,32,38,0.85)";
        ctx.beginPath(); ctx.arc(cx - 27 + i * 11, tileTopY + 23, 5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(169,184,164,0.8)";
        ctx.lineWidth = 1.2; ctx.stroke();
      }
    }
  }
}

function drawUnitBody(ctx, unit, cls, flash) {
  const robe = flash ? "#ffffff" : cls.robe;
  const trim = flash ? "#ffffff" : cls.trim;
  const wide = unit.cls === "brute" ? 20 : unit.cls === "spitter" ? 17.5 : 15;
  const hunched = unit.cls === "husk" || unit.cls === "brute";

  if (unit.cls === "shade") {
    // Wispy translucent tail instead of legs.
    ctx.globalAlpha = 0.88;
    const grad = ctx.createLinearGradient(0, -40, 0, 2);
    grad.addColorStop(0, flash ? "#fff" : "#4a4a72");
    grad.addColorStop(1, "rgba(51,51,84,0.25)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-14, -2);
    ctx.quadraticCurveTo(-8, -8, -5, -1);
    ctx.quadraticCurveTo(-1, -9, 3, -1);
    ctx.quadraticCurveTo(8, -8, 14, -2);
    ctx.lineTo(11, -34);
    ctx.quadraticCurveTo(0, -42, -11, -34);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.globalAlpha = 1;
  } else {
    // Boots and legs.
    ctx.fillStyle = flash ? "#fff" : "#3a2e22";
    roundedPath(ctx, -11, -6, 8.5, 6.5, 2.4); ctx.fill();
    roundedPath(ctx, 3, -6, 8.5, 6.5, 2.4); ctx.fill();
    ctx.fillStyle = flash ? "#fff" : "#4c4034";
    ctx.fillRect(-10, -14, 6.4, 9);
    ctx.fillRect(4, -14, 6.4, 9);
    // Tunic / armour with a shaded side and tattered hem for husks.
    const grad = ctx.createLinearGradient(-wide, 0, wide, 0);
    grad.addColorStop(0, robe);
    grad.addColorStop(0.55, robe);
    grad.addColorStop(1, flash ? "#fff" : "rgba(0,0,0,0.28)");
    ctx.fillStyle = robe;
    ctx.beginPath();
    if (unit.cls === "husk") {
      ctx.moveTo(-wide, -2);
      ctx.lineTo(-wide + 4, -8); ctx.lineTo(-6, -3); ctx.lineTo(-1, -9);
      ctx.lineTo(5, -3); ctx.lineTo(wide - 4, -8); ctx.lineTo(wide, -2);
    } else {
      ctx.moveTo(-wide, -3);
      ctx.quadraticCurveTo(0, 1.5, wide, -3);
    }
    ctx.lineTo(wide - 3.5, hunched ? -30 : -33);
    ctx.quadraticCurveTo(0, -40, -wide + 3.5, hunched ? -30 : -33);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = grad;
    ctx.globalAlpha = 0.5;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.stroke();
    // Belt, chest trim and emblem.
    ctx.fillStyle = trim;
    ctx.fillRect(-wide + 2.5, -18, (wide - 2.5) * 2, 4);
    ctx.fillRect(-1.9, -36, 3.8, 18);
    ctx.fillStyle = flash ? "#fff" : "#2e2418";
    roundedPath(ctx, -3.4, -19.4, 6.8, 6.8, 1.6); ctx.fill();
    ctx.fillStyle = COLORS.gold;
    ctx.beginPath(); ctx.arc(0, -16, 1.9, 0, Math.PI * 2); ctx.fill();
    if (unit.cls === "brute" || unit.cls === "vanguard" || cls.boss) {
      // Shoulder pauldrons.
      ctx.fillStyle = flash ? "#fff" : (cls.boss ? "#7d2b36" : "#7d8b99");
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.arc(s * (wide - 2), -32, 7.4, Math.PI, 0); ctx.fill();
        ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.6; ctx.stroke();
      }
    }
    if (unit.cls === "spitter") {
      // Swollen ember sac belly.
      const sac = ctx.createRadialGradient(2, -20, 2, 2, -18, 15);
      sac.addColorStop(0, flash ? "#fff" : "#e8a558");
      sac.addColorStop(1, flash ? "#fff" : "#a8642e");
      ctx.fillStyle = sac;
      ctx.beginPath(); ctx.ellipse(2, -18, 12.5, 13.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.fillStyle = "#ffd66e";
      for (const [ox, oy, r] of [[-4, -26, 3.4], [7, -29, 2.8], [10, -15, 3.8], [-2, -11, 2.6]]) {
        ctx.beginPath(); ctx.arc(ox, oy, r, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  // Arms.
  ctx.strokeStyle = robe;
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(9, -31); ctx.lineTo(17, -20); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-9, -31); ctx.lineTo(-16, -21); ctx.stroke();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(9, -27.4); ctx.lineTo(17, -16.6); ctx.stroke();

  // Head with face shading; enemies get glowing eyes and a brow.
  const headY = hunched ? -42 : -45;
  const skin = unit.side === "hero" ? "#f0c69c" : unit.cls === "shade" ? "#3d3d5c" : "#cfa58a";
  ctx.fillStyle = flash ? "#fff" : skin;
  ctx.beginPath(); ctx.arc(0, headY, 9.6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.fillStyle = "rgba(0,0,0,0.14)";
  ctx.beginPath(); ctx.arc(3.4, headY + 1, 7.6, -0.9, 1.2); ctx.fill();
  const eyeColor = unit.side === "hero" ? "#26221e" : "#ffd66e";
  ctx.fillStyle = eyeColor;
  ctx.beginPath();
  ctx.arc(3.6, headY - 0.4, 1.6, 0, Math.PI * 2);
  ctx.arc(-2.8, headY - 0.4, 1.6, 0, Math.PI * 2);
  ctx.fill();
  if (unit.side === "enemy") {
    ctx.strokeStyle = "rgba(20,12,10,0.8)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-5.4, headY - 4.6); ctx.lineTo(-0.6, headY - 2.8);
    ctx.moveTo(6.4, headY - 4.6); ctx.lineTo(1.6, headY - 2.8);
    ctx.stroke();
  } else {
    ctx.strokeStyle = "rgba(120,72,44,0.85)";
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.arc(0.6, headY + 3.4, 3.2, 0.25, Math.PI - 0.7);
    ctx.stroke();
  }
  return headY;
}

function drawUnitGear(ctx, unit, cls, flash, ui) {
  ctx.lineCap = "round";
  if (unit.cls === "vanguard") {
    ctx.fillStyle = flash ? "#fff" : "#9db4c9";
    ctx.beginPath(); ctx.arc(0, -47.5, 10.2, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = flash ? "#fff" : "#5a7fa8";
    ctx.fillRect(-10.2, -49, 20.4, 4);
    ctx.fillStyle = "#c8433a";
    ctx.beginPath();
    ctx.moveTo(0, -57.5); ctx.quadraticCurveTo(-11, -60, -15, -50);
    ctx.quadraticCurveTo(-7, -52, 0, -53.5); ctx.closePath(); ctx.fill();
    // Tower shield with lantern emblem.
    const shieldGrad = ctx.createLinearGradient(-27, 0, -11, 0);
    shieldGrad.addColorStop(0, flash ? "#fff" : "#6d94bc");
    shieldGrad.addColorStop(1, flash ? "#fff" : "#46688e");
    ctx.fillStyle = shieldGrad;
    ctx.beginPath();
    ctx.moveTo(-27, -36); ctx.lineTo(-11, -36); ctx.lineTo(-11, -16);
    ctx.quadraticCurveTo(-19, -8, -27, -16);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#d9e6f2"; ctx.lineWidth = 2.2; ctx.stroke();
    drawLanternIcon(ctx, -19, -25, 0.62);
    // Raised oathblade.
    ctx.strokeStyle = "#f2f6fa"; ctx.lineWidth = 4.2;
    ctx.beginPath(); ctx.moveTo(16, -21); ctx.lineTo(31, -43); ctx.stroke();
    ctx.strokeStyle = "rgba(160,200,240,0.65)"; ctx.lineWidth = 7.5;
    ctx.beginPath(); ctx.moveTo(21, -29); ctx.lineTo(31, -43); ctx.stroke();
    ctx.strokeStyle = "#8a6a1f"; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(12.5, -25.5); ctx.lineTo(19.5, -17.5); ctx.stroke();
  } else if (unit.cls === "lancer") {
    ctx.fillStyle = flash ? "#fff" : "#3f9e8f";
    ctx.beginPath(); ctx.arc(0, -47.5, 10.2, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.strokeStyle = "#f2c14e"; ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(-2, -56.5);
    ctx.quadraticCurveTo(-16, -62, -22, -50);
    ctx.stroke();
    // Long dawnlance with pennant.
    ctx.strokeStyle = "#7a5c38"; ctx.lineWidth = 3.8;
    ctx.beginPath(); ctx.moveTo(-11, -6); ctx.lineTo(27, -49); ctx.stroke();
    ctx.fillStyle = flash ? "#fff" : "#f2f6fa";
    ctx.beginPath();
    ctx.moveTo(27, -49); ctx.lineTo(36, -60); ctx.lineTo(33, -45);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = "#3f9e8f";
    ctx.beginPath();
    ctx.moveTo(24, -44); ctx.lineTo(11, -38); ctx.lineTo(21, -34);
    ctx.closePath(); ctx.fill();
  } else if (unit.cls === "archer") {
    ctx.fillStyle = flash ? "#fff" : "#4a6e34";
    ctx.beginPath();
    ctx.arc(0, -46, 10.8, Math.PI * 0.92, Math.PI * 2.08);
    ctx.lineTo(9, -36); ctx.lineTo(-9, -36);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.6; ctx.stroke();
    // Quiver on the back.
    ctx.fillStyle = "#6e5230";
    roundedPath(ctx, -19, -38, 7, 17, 2.6); ctx.fill();
    ctx.strokeStyle = "#d8c9a8"; ctx.lineWidth = 1.8;
    for (const qx of [-17, -14.4]) {
      ctx.beginPath(); ctx.moveTo(qx, -38); ctx.lineTo(qx - 1.6, -45); ctx.stroke();
    }
    // Big yew longbow, arrow nocked.
    ctx.strokeStyle = "#8a6238"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(19, -27, 20, -Math.PI * 0.44, Math.PI * 0.44); ctx.stroke();
    const topX = 19 + 20 * Math.cos(-Math.PI * 0.44);
    const topY = -27 + 20 * Math.sin(-Math.PI * 0.44);
    const botY = -27 + 20 * Math.sin(Math.PI * 0.44);
    ctx.strokeStyle = "rgba(245,245,225,0.92)"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(topX, topY); ctx.lineTo(topX - 3, -27); ctx.lineTo(topX, botY); ctx.stroke();
    ctx.strokeStyle = "#e8dcc0"; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(4, -27); ctx.lineTo(36, -27); ctx.stroke();
    ctx.fillStyle = "#f2f6fa";
    ctx.beginPath();
    ctx.moveTo(38, -27); ctx.lineTo(31, -30.6); ctx.lineTo(31, -23.4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#c8433a";
    ctx.beginPath();
    ctx.moveTo(5, -27); ctx.lineTo(0, -31); ctx.lineTo(1.5, -27); ctx.lineTo(0, -23);
    ctx.closePath(); ctx.fill();
  } else if (unit.cls === "mage") {
    ctx.fillStyle = flash ? "#fff" : "#6e4a9e";
    ctx.beginPath();
    ctx.moveTo(-12.5, -49); ctx.lineTo(12.5, -49); ctx.lineTo(3, -72);
    ctx.quadraticCurveTo(0, -66, -4, -58);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.7; ctx.stroke();
    ctx.fillStyle = "#f2c14e";
    ctx.beginPath(); ctx.arc(3, -72, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(-13.5, -51.5, 27, 4.2);
    text(ctx, "★", -3, -56, 10, "#ffd66e", "center", true);
    // Emberstaff with a glowing orb and drifting sparks.
    ctx.strokeStyle = "#5e4526"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(17, -1); ctx.lineTo(19.5, -50); ctx.stroke();
    const pulse = ui.frozen ? 1 : 0.85 + 0.3 * Math.sin(ui.time / 300);
    const orbGlow = ctx.createRadialGradient(20, -56, 1, 20, -56, 17 * pulse);
    orbGlow.addColorStop(0, "rgba(255,205,110,0.98)");
    orbGlow.addColorStop(0.45, "rgba(255,140,50,0.55)");
    orbGlow.addColorStop(1, "rgba(255,120,40,0)");
    ctx.fillStyle = orbGlow;
    ctx.beginPath(); ctx.arc(20, -56, 17 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffb35c";
    ctx.beginPath(); ctx.arc(20, -56, 5.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff0d0";
    ctx.beginPath(); ctx.arc(18.4, -58, 2, 0, Math.PI * 2); ctx.fill();
  } else if (unit.cls === "warden") {
    ctx.strokeStyle = "rgba(255,214,110,0.98)";
    ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.ellipse(0, -59, 10.5, 3.8, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = flash ? "#fff" : "#a8832f";
    ctx.beginPath(); ctx.arc(0, -47.5, 10.2, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = "#ffd66e";
    ctx.beginPath(); ctx.arc(0, -54, 2.6, 0, Math.PI * 2); ctx.fill();
    // Lantern mace held high, halo of warm light.
    ctx.strokeStyle = "#6e5230"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(16, -19); ctx.lineTo(23, -38); ctx.stroke();
    drawLanternIcon(ctx, 24.5, -47, 1.12);
  } else if (unit.cls === "husk") {
    ctx.fillStyle = flash ? "#fff" : "#5e4238";
    ctx.beginPath();
    ctx.arc(0, -45, 10.6, Math.PI * 0.88, Math.PI * 2.12);
    ctx.lineTo(8, -34); ctx.lineTo(-8, -34);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.6; ctx.stroke();
    // Oversized rusty cleaver.
    ctx.strokeStyle = "#5e4526"; ctx.lineWidth = 3.8;
    ctx.beginPath(); ctx.moveTo(15, -20); ctx.lineTo(22, -31); ctx.stroke();
    ctx.fillStyle = flash ? "#fff" : "#a89c8e";
    ctx.beginPath();
    ctx.moveTo(20, -44); ctx.lineTo(36, -40); ctx.lineTo(33, -26); ctx.lineTo(20, -29);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.7; ctx.stroke();
    ctx.fillStyle = "rgba(150,80,40,0.65)";
    ctx.beginPath(); ctx.arc(29, -35, 3.2, 0, Math.PI * 2); ctx.fill();
  } else if (unit.cls === "spitter") {
    ctx.fillStyle = flash ? "#fff" : "#7a4a26";
    ctx.beginPath(); ctx.arc(0, -47.5, 9.8, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = "#ffb35c";
    ctx.beginPath(); ctx.arc(0, -56, 3, 0, Math.PI * 2); ctx.fill();
    // Ember nozzle arm.
    ctx.strokeStyle = flash ? "#fff" : "#a06a3a"; ctx.lineWidth = 6.5;
    ctx.beginPath(); ctx.moveTo(12, -28); ctx.lineTo(24, -33); ctx.stroke();
    ctx.fillStyle = "#5e3a1e";
    ctx.beginPath(); ctx.arc(26, -33.5, 4.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffb35c";
    ctx.beginPath(); ctx.arc(27.5, -33.5, 2.2, 0, Math.PI * 2); ctx.fill();
  } else if (unit.cls === "brute") {
    ctx.fillStyle = flash ? "#fff" : "#4c343c";
    ctx.beginPath(); ctx.arc(0, -46, 10.4, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.strokeStyle = "#e0d0aa"; ctx.lineWidth = 4.2;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 9, -50);
      ctx.quadraticCurveTo(s * 19, -56, s * 18, -43);
      ctx.stroke();
    }
    // Slag maul, head bigger than its own.
    ctx.strokeStyle = "#5e4526"; ctx.lineWidth = 4.6;
    ctx.beginPath(); ctx.moveTo(16, -19); ctx.lineTo(27, -42); ctx.stroke();
    const maulGrad = ctx.createLinearGradient(19, -58, 38, -40);
    maulGrad.addColorStop(0, flash ? "#fff" : "#8a858c");
    maulGrad.addColorStop(1, flash ? "#fff" : "#555158");
    ctx.fillStyle = maulGrad;
    roundedPath(ctx, 19, -58, 19, 18, 3.5); ctx.fill();
    ctx.strokeStyle = "#332f36"; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = "rgba(255,122,40,0.85)"; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(23, -50); ctx.lineTo(29, -46); ctx.lineTo(34, -51);
    ctx.stroke();
  } else if (unit.cls === "shade") {
    ctx.fillStyle = flash ? "#fff" : "#2c2c48";
    ctx.beginPath();
    ctx.arc(0, -45, 10.6, Math.PI * 0.82, Math.PI * 2.18);
    ctx.lineTo(7, -33); ctx.lineTo(-7, -33);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.6; ctx.stroke();
    // Twin ash knives, crossed.
    ctx.strokeStyle = "#d8d8f2"; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(16, -20); ctx.lineTo(30, -36); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-15, -21); ctx.lineTo(-29, -37); ctx.stroke();
    ctx.strokeStyle = "rgba(170,170,230,0.5)"; ctx.lineWidth = 6.5;
    ctx.beginPath(); ctx.moveTo(22, -28); ctx.lineTo(30, -36); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-21, -29); ctx.lineTo(-29, -37); ctx.stroke();
  } else if (cls.boss) {
    // Crown and crownfire blade.
    ctx.fillStyle = "#f2c14e";
    ctx.beginPath();
    ctx.moveTo(-10.5, -50); ctx.lineTo(-10.5, -61); ctx.lineTo(-5.2, -54);
    ctx.lineTo(0, -64); ctx.lineTo(5.2, -54); ctx.lineTo(10.5, -61);
    ctx.lineTo(10.5, -50);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#a87c1a"; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = "#c8433a";
    ctx.beginPath(); ctx.arc(0, -54.5, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(255,120,40,0.6)"; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(21, -28); ctx.lineTo(34, -48); ctx.stroke();
    ctx.strokeStyle = "#ffc46e"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(17, -21); ctx.lineTo(34, -48); ctx.stroke();
    ctx.strokeStyle = "#8a6a1f"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(13, -26); ctx.lineTo(21, -17); ctx.stroke();
  }
}

function drawUnit(ctx, state, unit, ui) {
  const cls = classOf(unit);
  const anim = ui.unitAnim && ui.unitAnim[unit.uid];
  const gx = anim ? anim.x : unit.x;
  const gy = anim ? anim.y : unit.y;
  const cx = BOARD_X + gx * TILE + TILE / 2 + (anim && anim.dx ? anim.dx : 0);
  const baseY = BOARD_Y + gy * TILE + TILE - 8;
  const dir = unit.side === "hero" ? 1 : -1;
  const scale = cls.boss ? 1.42 : unit.cls === "brute" ? 1.34 : 1.24;
  const bob = ui.frozen ? 0 : Math.sin(ui.time / 480 + unit.uid * 1.7) * 1.5;
  const flash = !!(anim && anim.flash > 0);


  // Shadow + team ring.
  ctx.fillStyle = "rgba(0,0,0,0.36)";
  ctx.beginPath(); ctx.ellipse(cx, baseY + 3.5, 23 * scale, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = unit.side === "hero" ? "#5aa2e8" : "#e05a4a";
  ctx.lineWidth = 3.2;
  ctx.beginPath(); ctx.ellipse(cx, baseY + 3.5, 25 * scale, 8.6, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.ellipse(cx, baseY + 2.4, 25 * scale, 8.6, 0, Math.PI * 1.08, Math.PI * 1.72); ctx.stroke();

  const current = currentUnit(state);
  if (current && current.uid === unit.uid && !state.over) {
    const pulse = ui.frozen ? 0.8 : 0.55 + 0.32 * Math.sin(ui.time / 260);
    ctx.strokeStyle = "rgba(242,193,78," + pulse + ")";
    ctx.lineWidth = 3.8;
    ctx.beginPath(); ctx.ellipse(cx, baseY + 3.5, 30 * scale, 11, 0, 0, Math.PI * 2); ctx.stroke();
    const ay = baseY - 84 * scale + (ui.frozen ? 0 : Math.sin(ui.time / 240) * 3.4);
    ctx.fillStyle = COLORS.gold;
    ctx.strokeStyle = "rgba(90,60,10,0.85)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - 8.5, ay); ctx.lineTo(cx + 8.5, ay); ctx.lineTo(cx, ay + 12);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  ctx.save();
  ctx.translate(cx, baseY + bob);
  ctx.scale(dir * scale, scale);
  if (cls.boss) {
    // Flowing cape behind everything.
    const capeGrad = ctx.createLinearGradient(0, -46, 0, 0);
    capeGrad.addColorStop(0, flash ? "#fff" : "#5e2430");
    capeGrad.addColorStop(1, flash ? "#fff" : "#33121c");
    ctx.fillStyle = capeGrad;
    ctx.beginPath();
    ctx.moveTo(-7, -46);
    ctx.quadraticCurveTo(-28, -20, -26, 1);
    ctx.lineTo(12, 1);
    ctx.quadraticCurveTo(9, -24, 7, -42);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.8; ctx.stroke();
  }
  drawUnitBody(ctx, unit, cls, flash);
  drawUnitGear(ctx, unit, cls, flash, ui);
  ctx.restore();
}

// ---- Combat effects ----------------------------------------------------
// Every strike and ability spawns one of these in the real game; the
// screenshot poses freeze the same effects mid-flight. t runs 0..1.

function effectParticles(ctx, cx, cy, t, count, color, spread, rise) {
  for (let i = 0; i < count; i++) {
    const angle = tileHash(i, 31) * Math.PI * 2;
    const dist = (0.25 + tileHash(i, 37) * 0.75) * spread * t;
    const px = cx + Math.cos(angle) * dist;
    const py = cy + Math.sin(angle) * dist * 0.62 - rise * t;
    ctx.globalAlpha = Math.max(0, 1 - t) * 0.95;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(px, py, 2.6 * (1 - t * 0.55) + 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawArrowFlight(ctx, from, to, t, color) {
  const arc = Math.sin(Math.min(1, t) * Math.PI) * 46;
  const px = from.px + (to.px - from.px) * t;
  const py = from.py - 34 + (to.py - 30 - (from.py - 34)) * t - arc;
  const angle = Math.atan2(
    (to.py - 30 - (from.py - 34)) - Math.cos(Math.min(1, t) * Math.PI) * 46,
    to.px - from.px);
  // Trail.
  ctx.strokeStyle = "rgba(255,240,205,0.8)";
  ctx.lineWidth = 3.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let i = 0; i <= 6; i++) {
    const tt = Math.max(0, t - i * 0.045);
    const tx = from.px + (to.px - from.px) * tt;
    const ty = from.py - 34 + (to.py - 30 - (from.py - 34)) * tt -
      Math.sin(Math.min(1, tt) * Math.PI) * 46;
    if (i === 0) ctx.moveTo(tx, ty);
    else ctx.lineTo(tx, ty);
  }
  ctx.stroke();
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(angle);
  const headGlow = ctx.createRadialGradient(px, py, 1, px, py, 20);
  headGlow.addColorStop(0, "rgba(255,230,170,0.85)");
  headGlow.addColorStop(1, "rgba(255,210,130,0)");
  ctx.fillStyle = headGlow;
  ctx.beginPath(); ctx.arc(px, py, 20, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = color || "#e8dcc0";
  ctx.lineWidth = 4.4;
  ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(16, 0); ctx.stroke();
  ctx.fillStyle = "#f2f6fa";
  ctx.beginPath();
  ctx.moveTo(25, 0); ctx.lineTo(14, -5.5); ctx.lineTo(14, 5.5);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#c8433a";
  ctx.beginPath();
  ctx.moveTo(-21, 0); ctx.lineTo(-28, -7); ctx.lineTo(-25, 0); ctx.lineTo(-28, 7);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawSlashArc(ctx, cx, cy, t, color, flip) {
  // Diagonal blade streaks across the target, revealed by progress,
  // with an impact starburst — readable even in a shrunk contact sheet.
  const dir = flip ? -1 : 1;
  const reveal = Math.min(1, t * 1.5);
  ctx.lineCap = "round";
  for (const [off, width, alpha] of [[-13, 13, 0.35], [0, 8, 0.85], [13, 5, 1]]) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha * Math.sin(Math.min(1, t) * Math.PI);
    ctx.lineWidth = width;
    const x0 = cx - dir * 34, y0 = cy - 66 + off;
    const x1 = cx + dir * 34, y1 = cy - 6 + off;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy - 44 + off,
      x0 + (x1 - x0) * reveal, y0 + (y1 - y0) * reveal);
    ctx.stroke();
  }
  ctx.globalAlpha = Math.sin(Math.min(1, t) * Math.PI);
  ctx.strokeStyle = "#fff6da";
  ctx.lineWidth = 3.4;
  for (let i = 0; i < 6; i++) {
    const angle = i * 1.047 + 0.4;
    const inner = 12 + t * 10, outer = 26 + t * 26;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * inner, cy - 34 + Math.sin(angle) * inner);
    ctx.lineTo(cx + Math.cos(angle) * outer, cy - 34 + Math.sin(angle) * outer);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  effectParticles(ctx, cx, cy - 32, t, 13, "#ffe9b0", 46, 8);
}

function drawEffects(ctx, ui, onlyKind) {
  for (const fx of ui.effects || []) {
    if (onlyKind && fx.kind !== onlyKind) continue;
    const t = Math.min(1, fx.t);
    const target = tileCenter(fx.x, fx.y);
    if (fx.kind === "arrow" || fx.kind === "emberbolt") {
      const from = tileCenter(fx.fromX, fx.fromY);
      drawArrowFlight(ctx, from, target, t,
        fx.kind === "emberbolt" ? "#ffb35c" : "#e8dcc0");
      if (fx.kind === "emberbolt") {
        effectParticles(ctx, target.px, target.py - 28, t, 7, "#ff9a4a", 22, 10);
      }
    } else if (fx.kind === "slash") {
      drawSlashArc(ctx, target.px, target.py, t, fx.color || "#eaf2fa", fx.flip);
    } else if (fx.kind === "cleave") {
      const c = tileCenter(fx.x, fx.y);
      ctx.strokeStyle = "#ffe9b0";
      ctx.globalAlpha = Math.sin(t * Math.PI) * 0.95;
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(c.px, c.py - 16, 34 + t * 44, -0.4 + t * 4.6, 1.5 + t * 4.6);
      ctx.stroke();
      ctx.globalAlpha = 1;
      effectParticles(ctx, c.px, c.py - 18, t, 14, "#ffd66e", 72, 4);
    } else if (fx.kind === "skewer") {
      const from = tileCenter(fx.fromX, fx.fromY);
      const endX = from.px + (target.px - from.px) * Math.min(1, t * 1.25);
      const endY = from.py - 32 + (target.py - 32 - (from.py - 32)) * Math.min(1, t * 1.25);
      ctx.strokeStyle = "rgba(190,240,225,0.95)";
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(from.px, from.py - 32); ctx.lineTo(endX, endY); ctx.stroke();
      effectParticles(ctx, target.px, target.py - 30, t, 10, "#b8f0dc", 36, 8);
    } else if (fx.kind === "fireball") {
      const from = tileCenter(fx.fromX, fx.fromY);
      if (t < 0.45) {
        const tt = t / 0.45;
        const px = from.px + (target.px - from.px) * tt;
        const py = from.py - 52 + (target.py - 24 - (from.py - 52)) * tt -
          Math.sin(tt * Math.PI) * 54;
        const glow = ctx.createRadialGradient(px, py, 2, px, py, 30);
        glow.addColorStop(0, "rgba(255,220,150,1)");
        glow.addColorStop(0.4, "rgba(255,140,50,0.85)");
        glow.addColorStop(1, "rgba(255,90,30,0)");
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(px, py, 30, 0, Math.PI * 2); ctx.fill();
        effectParticles(ctx, px, py, tt, 8, "#ffb35c", 26, 2);
      } else {
        const bt = (t - 0.45) / 0.55;
        for (const tile of fx.tiles || [{ x: fx.x, y: fx.y }]) {
          const c = tileCenter(tile.x, tile.y);
          const flame = ctx.createRadialGradient(c.px, c.py - 14, 3, c.px, c.py - 14, 46);
          flame.addColorStop(0, "rgba(255,226,160," + (0.95 - bt * 0.5) + ")");
          flame.addColorStop(0.5, "rgba(255,130,45," + (0.8 - bt * 0.45) + ")");
          flame.addColorStop(1, "rgba(200,60,25,0)");
          ctx.fillStyle = flame;
          ctx.beginPath(); ctx.arc(c.px, c.py - 14, 46, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "rgba(255,196,110," + (1 - bt) + ")";
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.ellipse(c.px, c.py + 12, 14 + bt * 34, 6 + bt * 13, 0, 0, Math.PI * 2);
          ctx.stroke();
          effectParticles(ctx, c.px, c.py - 16, bt, 10, "#ffb35c", 44, 30);
        }
      }
    } else if (fx.kind === "volley") {
      for (const [i, tile] of (fx.tiles || []).entries()) {
        const c = tileCenter(tile.x, tile.y);
        const local = Math.max(0, Math.min(1, t * 1.35 - tileHash(i, 41) * 0.3));
        if (local <= 0) continue;
        const ax = c.px - 52 + local * 52;
        const ay = c.py - 118 + local * 96;
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(1.1);
        ctx.strokeStyle = "#e8dcc0"; ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(-15, 0); ctx.lineTo(12, 0); ctx.stroke();
        ctx.fillStyle = "#f2f6fa";
        ctx.beginPath();
        ctx.moveTo(17, 0); ctx.lineTo(10, -3.6); ctx.lineTo(10, 3.6);
        ctx.closePath(); ctx.fill();
        ctx.restore();
        if (local > 0.85) effectParticles(ctx, c.px, c.py - 8, (local - 0.85) / 0.15, 4, "#d8c9a8", 16, 4);
      }
    } else if (fx.kind === "heal") {
      const glow = ctx.createRadialGradient(target.px, target.py - 26, 4, target.px, target.py - 26, 52);
      glow.addColorStop(0, "rgba(190,255,200," + (0.75 - t * 0.4) + ")");
      glow.addColorStop(1, "rgba(110,220,140,0)");
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(target.px, target.py - 26, 52, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(170,240,180," + (1 - t) + ")";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(target.px, target.py + 16, 12 + t * 30, 5 + t * 11, 0, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 7; i++) {
        const sx = target.px - 24 + tileHash(i, 43) * 48;
        const sy = target.py + 6 - t * (46 + tileHash(i, 47) * 30);
        ctx.globalAlpha = Math.max(0, 1 - t * 0.8);
        ctx.strokeStyle = "#b8f0c0";
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(sx - 4.5, sy); ctx.lineTo(sx + 4.5, sy);
        ctx.moveTo(sx, sy - 4.5); ctx.lineTo(sx, sy + 4.5);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (fx.kind === "chargeup") {
      for (let i = 0; i < 12; i++) {
        const angle = tileHash(i, 53) * Math.PI * 2 + t * 5.2;
        const radius = 48 - t * 24;
        const px = target.px + Math.cos(angle) * radius;
        const py = target.py - 34 + Math.sin(angle) * radius * 0.72 - t * 16;
        ctx.globalAlpha = 0.35 + t * 0.65;
        ctx.fillStyle = fx.color || "#ffb35c";
        ctx.beginPath(); ctx.arc(px, py, 3.4 + t * 3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "rgba(255,180,90," + (0.5 + t * 0.5) + ")";
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.ellipse(target.px, target.py + 18, 30 - t * 8, 10 - t * 3, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.kind === "lanternburst") {
      for (let i = 0; i < 26; i++) {
        const lx = BOARD_X + tileHash(i, 59) * COLS * TILE;
        const ly = BOARD_Y + 46 + tileHash(i, 67) * (ROWS * TILE - 110) - t * 70;
        drawLanternIcon(ctx, lx, ly, 0.55 + tileHash(i, 71) * 0.5);
      }

    }
  }
}

function drawFloaters(ctx, ui) {
  for (const floater of ui.floaters) {
    const c = tileCenter(floater.x, floater.y);
    const rise = floater.t * 50;
    const alpha = Math.max(0, 1 - floater.t * 0.8);
    ctx.globalAlpha = alpha;
    const size = floater.crit ? 32 : floater.label === "MISS" ? 18 : 26;
    ctx.font = "800 " + size + "px " + SANS;
    ctx.textAlign = "center";
    ctx.lineWidth = 5;
    ctx.strokeStyle = "rgba(0,0,0,0.78)";
    const label = floater.crit ? "CRIT!" : floater.label;
    ctx.strokeText(label, c.px, c.py - 44 - rise);
    ctx.fillStyle = floater.color;
    ctx.fillText(label, c.px, c.py - 44 - rise);
    ctx.globalAlpha = 1;
  }
}

// ---- HUD -----------------------------------------------------------------

function drawCooldownPips(ctx, unit, x, y) {
  const ability = classOf(unit).ability;
  if (!ability) return;
  for (let i = 0; i < ability.cooldown; i++) {
    const filled = unit.cooldown === 0 || i >= unit.cooldown;
    ctx.fillStyle = filled ? COLORS.gold : "rgba(60,78,84,0.9)";
    ctx.strokeStyle = filled ? "#8a6a1f" : "#4a5e64";
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(x + i * 15, y, 5.4, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
}

function drawHud(ctx, state, ui) {
  const x = HUD_X, w = HUD_W;
  // Objective with chapter progress.
  panel(ctx, x, 88, w, 58);
  text(ctx, "🎯 OBJECTIVE", x + 14, 108, 13, COLORS.gold, "left", true);
  const progress = "Chapter " + (state.chapterIndex + 1) + " / 3 · Foes left " +
    livingEnemies(state).length + " · Felled " + state.foesFelled;
  text(ctx, progress, x + w - 14, 108, 12, COLORS.dim, "right", true);
  wrap(ctx, state.chapter.objective, x + 14, 126, w - 28, 13.5, COLORS.ink, 16, 2);

  // Unit card: hovered unit if any, else the acting unit.
  const unit = ui.inspectUnit || currentUnit(state);
  panel(ctx, x, 154, w, 122);
  if (unit) {
    const cls = classOf(unit);
    const sideColor = unit.side === "hero" ? "#8fc3f2" : "#ff9a8a";
    ctx.fillStyle = cls.robe;
    ctx.beginPath(); ctx.arc(x + 32, 184, 19, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = cls.trim; ctx.lineWidth = 2.2; ctx.stroke();
    drawClassGlyph(ctx, unit.cls, x + 32, 184, 1.55, "#ffffff");
    text(ctx, unit.name, x + 60, 182, 21, sideColor, "left", true, SERIF);
    text(ctx, cls.name + " · " + cls.weapon + (unit.side === "hero" ? " · Lv" + unit.level : ""),
      x + 60, 201, 13, COLORS.dim);
    ctx.fillStyle = "#1c2a30";
    roundedPath(ctx, x + 14, 209, w - 112, 12, 4); ctx.fill();
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = frac > 0.5 ? "#69c86e" : frac > 0.28 ? "#e8b64a" : "#e05a4a";
    if (frac > 0) {
      roundedPath(ctx, x + 14, 209, Math.max(7, (w - 112) * frac), 12, 4); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.32)";
      ctx.fillRect(x + 16, 211, Math.max(4, (w - 112) * frac - 4), 3.4);
    }
    text(ctx, "HP " + Math.max(0, unit.hp) + " / " + unit.maxHp,
      x + w - 14, 220, 14.5, COLORS.ink, "right", true);
    const range = unit.minRange === unit.maxRange ? String(unit.minRange)
      : unit.minRange + "-" + unit.maxRange;
    text(ctx, "ATK " + unit.atk + "   DEF " + unit.def + "   SPD " + unit.spd +
      "   MOVE " + unit.move + "   RNG " + range + "   CRIT " + unit.crit + "%",
      x + 14, 240, 14.5, COLORS.ink, "left", true);
    const terr = terrainAt(state, unit.x, unit.y);
    const terrBonus = (terr.def ? " +" + terr.def + " DEF" : "") +
      (terr.evade ? " +" + terr.evade + " evade" : "") +
      (terr.heal ? " heals " + terr.heal : "") +
      (terr.burn ? " burns " + terr.burn : "");
    if (unit.side === "hero" && cls.ability) {
      const ready = unit.cooldown === 0;
      text(ctx, "★ " + cls.ability.name + (ready ? " READY" : " in " + unit.cooldown),
        x + 14, 262, 13.5, ready ? COLORS.gold : COLORS.dim, "left", true);
      drawCooldownPips(ctx, unit, x + 148, 257);
      text(ctx, "on " + terr.name + terrBonus +
        (unit.burnTurns > 0 ? " · 🔥" + unit.burnTurns : ""),
        x + w - 14, 262, 12, COLORS.dim, "right");
    } else {
      text(ctx, "Standing on " + terr.name + terrBonus +
        (unit.burnTurns > 0 ? " · 🔥 burning " + unit.burnTurns + " turns" : ""),
        x + 14, 262, 13, unit.burnTurns > 0 ? "#ffb35c" : COLORS.dim);
    }
  }

  // Forecast / ability / terrain panel.
  panel(ctx, x, 284, w, 168);
  if (ui.abilityInfo) {
    const info = ui.abilityInfo;
    text(ctx, "★ ABILITY TARGETING", x + 14, 306, 13, COLORS.gold, "left", true);
    text(ctx, info.legal ? "Click to unleash · Esc cancels" : "Not a legal target",
      x + w - 14, 306, 12, info.legal ? COLORS.good : COLORS.bad, "right", true);
    drawClassGlyph(ctx, info.unit.cls, x + 26, 324, 1.3, COLORS.gold);
    text(ctx, info.unit.name + " — " + info.ability.name, x + 44, 331, 18,
      COLORS.ink, "left", true);
    wrap(ctx, info.ability.text, x + 14, 351, w - 28, 13.5, COLORS.dim, 16, 2);
    const dmgMult = info.ability.id === "volley" ? 0.6
      : info.ability.id === "cleave" ? 0.7 : 1;
    if (info.caught.length) {
      text(ctx, "Caught in the gold area:", x + 14, 392, 14, "#ffd66e", "left", true);
      info.caught.slice(0, 3).forEach((foe, i) => {
        const fc = strikeForecast(state, info.unit, foe, info.unit.x, info.unit.y, {
          dmgMult, single: true, ability: true,
          ignoreHalfDef: info.ability.id === "fireball",
        });
        const lethal = fc.damage >= foe.hp;
        text(ctx, "• " + foe.name + "  HP " + foe.hp + "/" + foe.maxHp +
          "  →  −" + fc.damage + " DMG" + (lethal ? "  ☠" : "") +
          (info.ability.id === "fireball" ? "  +🔥burn" : ""),
          x + 24, 413 + i * 18, 13.5, lethal ? "#ff8a7a" : "#ffb0a4", "left", lethal);
      });
    } else {
      text(ctx, info.legal ? "No foe in the gold area yet — aim again."
        : "Aim within range; the gold area shows the effect.",
        x + 14, 392, 14, COLORS.dim);
    }
  } else if (ui.forecastInfo) {
    const { attacker, defender, fc, moveNote } = ui.forecastInfo;
    text(ctx, "⚔ COMBAT FORECAST", x + 14, 306, 13, COLORS.gold, "left", true);
    text(ctx, "hit " + fc.attack.hit + "% · crit " + fc.attack.crit + "%",
      x + w - 14, 306, 12, COLORS.dim, "right", true);
    drawClassGlyph(ctx, attacker.cls, x + 24, 324, 1.25, "#8fc3f2");
    text(ctx, attacker.name + "  →  " + defender.name, x + 42, 331, 17.5,
      COLORS.ink, "left", true);
    if (moveNote) text(ctx, moveNote, x + 14, 349, 12.5, "#8fc3f2");
    const a = fc.attack;
    const dmgText = a.strikes > 1 ? a.damage + " x2" : String(a.damage);
    const statY = moveNote ? 374 : 368;
    text(ctx, "DMG " + dmgText, x + 14, statY, 21, "#ffd66e", "left", true);
    text(ctx, "HIT " + a.hit + "%", x + 146, statY, 21, COLORS.ink, "left", true);
    text(ctx, "CRIT " + a.crit + "%", x + 264, statY, 21, COLORS.ink, "left", true);
    // Defender HP before → after, as a bar with the damage carved out.
    const barY = statY + 10, barW = w - 196;
    ctx.fillStyle = "#1c2a30";
    roundedPath(ctx, x + 14, barY, barW, 11, 4); ctx.fill();
    const after = Math.max(0, defender.hp - a.damage * a.strikes);
    ctx.fillStyle = after > 0 ? "#69c86e" : "#e05a4a";
    if (after > 0) {
      roundedPath(ctx, x + 14, barY, Math.max(6, barW * after / defender.maxHp), 11, 4);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(255,120,90,0.85)";
    const lostX = x + 14 + barW * after / defender.maxHp;
    const lostW = barW * Math.min(defender.hp, a.damage * a.strikes) / defender.maxHp;
    if (lostW > 2) ctx.fillRect(lostX, barY, lostW, 11);
    text(ctx, "HP " + defender.hp + " → " + after +
      (a.lethal ? "  ☠ LETHAL" : ""),
      x + 22 + barW, barY + 10, 13.5, a.lethal ? "#ff8a7a" : COLORS.ink, "left", true);
    let ly = barY + 32;
    if (fc.counter) {
      const c = fc.counter;
      const cDmg = c.strikes > 1 ? c.damage + " x2" : String(c.damage);
      text(ctx, "Counter: DMG " + cDmg + " · HIT " + c.hit + "% · CRIT " + c.crit + "%",
        x + 14, ly, 14.5, "#ff9a8a", "left", true);
    } else {
      text(ctx, "Counter: none — safe strike", x + 14, ly, 14.5, COLORS.good, "left", true);
    }
    ly += 21;
    const notes = a.notes.length ? a.notes : [a.defTerrainName + " — no cover bonus"];
    let chipX = x + 14;
    ctx.font = "700 11.5px " + SANS;
    for (const note of notes.slice(0, 3)) {
      const chipW = ctx.measureText(note).width + 18;
      if (chipX + chipW > x + w - 10) break;
      ctx.fillStyle = "rgba(242,193,78,0.16)";
      ctx.strokeStyle = "rgba(242,193,78,0.55)";
      ctx.lineWidth = 1.2;
      roundedPath(ctx, chipX, ly - 14, chipW, 20, 10);
      ctx.fill(); ctx.stroke();
      text(ctx, note, chipX + 9, ly, 11.5, "#ffe9b0", "left", true);
      chipX += chipW + 7;
    }
  } else if (ui.hoverTile) {
    const { x: hx, y: hy } = ui.hoverTile;
    const terr = terrainAt(state, hx, hy);
    text(ctx, "🗺 " + terr.name.toUpperCase(), x + 14, 306, 13, COLORS.gold, "left", true);
    const lines = [];
    if (!terr.passable) lines.push("Impassable.");
    else {
      lines.push("Move cost " + terr.cost + (terr.def ? " · +" + terr.def + " DEF" : "") +
        (terr.evade ? " · +" + terr.evade + " evade" : ""));
      if (terr.highGround) lines.push("Ranged units: +1 range, +10 hit from here.");
      if (terr.heal) lines.push("Heals holder " + terr.heal + " HP each turn. Seize objective.");
      if (terr.burn) lines.push("Burns for " + terr.burn + " at turn start.");
      if (terr.name === "Meadow") lines.push("Open ground. No cover, no tricks.");
      if (terr.name === "Bridge") lines.push("The only dry crossing. A chokepoint.");
    }
    lines.forEach((line, i) => text(ctx, line, x + 14, 332 + i * 20, 14, COLORS.ink));
    const occupant = unitAt(state, hx, hy);
    if (occupant) {
      text(ctx, occupant.name + " stands here — HP " + occupant.hp + "/" + occupant.maxHp,
        x + 14, 332 + lines.length * 20 + 6, 13.5,
        occupant.side === "hero" ? "#8fc3f2" : "#ff9a8a", "left", true);
    }
    const acting = currentUnit(state);
    if (acting && acting.side === "hero" && ui.phase === "player") {
      wrap(ctx, acting.name + " to act: click a blue tile to move, a ringed foe to strike, " +
        "or use ★ " + classOf(acting).ability.name + ". Hover a foe for the forecast.",
        x + 14, 424, w - 28, 12.5, COLORS.dim, 16, 2);
    }
  } else {
    text(ctx, "Hover the board for terrain and forecasts.", x + 14, 330, 14, COLORS.dim);
  }

  // Buttons.
  for (const btn of ui.buttons) {
    const grad = ctx.createLinearGradient(btn.x, btn.y, btn.x, btn.y + btn.h);
    if (btn.active) {
      grad.addColorStop(0, "rgba(150,110,32,0.98)");
      grad.addColorStop(1, "rgba(96,70,18,0.98)");
    } else if (btn.ready && btn.enabled) {
      grad.addColorStop(0, "rgba(64,92,72,0.98)");
      grad.addColorStop(1, "rgba(36,62,50,0.98)");
    } else if (btn.enabled) {
      grad.addColorStop(0, "rgba(44,74,80,0.98)");
      grad.addColorStop(1, "rgba(26,48,54,0.98)");
    } else {
      grad.addColorStop(0, "rgba(28,42,46,0.85)");
      grad.addColorStop(1, "rgba(18,30,34,0.85)");
    }
    ctx.fillStyle = grad;
    ctx.strokeStyle = btn.active ? COLORS.gold
      : btn.ready && btn.enabled ? "rgba(242,193,78,0.8)"
      : btn.enabled ? "#5a7d74" : "#33454a";
    ctx.lineWidth = btn.active ? 2.6 : 1.6;
    roundedPath(ctx, btn.x, btn.y, btn.w, btn.h, 8);
    ctx.fill(); ctx.stroke();
    text(ctx, btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 5.5, 15,
      btn.enabled || btn.active ? COLORS.ink : "#6d7d76", "center", true);
  }

  // Battle log, latest first.
  panel(ctx, x, 590, w, 110);
  text(ctx, "📜 BATTLE LOG", x + 14, 610, 12, COLORS.gold, "left", true);
  state.log.slice(0, 5).forEach((entry, i) => {
    const color = entry.kind === "good" ? "#a8dcb0"
      : entry.kind === "bad" ? "#ffb0a4" : COLORS.dim;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x + 18, 622 + i * 15.5, 3, 0, Math.PI * 2); ctx.fill();
    ctx.font = "12.5px " + SANS;
    let shown = entry.text;
    while (ctx.measureText(shown).width > w - 48 && shown.length > 8) {
      shown = shown.slice(0, -1);
    }
    if (shown !== entry.text) shown = shown.slice(0, -1) + "…";
    text(ctx, shown, x + 28, 626 + i * 15.5, 12.5, color);
  });
}

function drawBanner(ctx, state, ui) {
  if (!ui.banner) return;
  const alpha = ui.frozen ? 1 : Math.min(1, ui.banner.t * 3) *
    Math.max(0, 1 - Math.max(0, ui.banner.t - 0.72) * 3.4);
  if (alpha <= 0) return;
  ctx.globalAlpha = alpha;
  const bw = 620, bh = 112, bx = BOARD_X + (COLS * TILE - bw) / 2, by = 298;
  ctx.fillStyle = "rgba(10,20,24,0.92)";
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 2.2;
  roundedPath(ctx, bx, by, bw, bh, 13);
  ctx.fill(); ctx.stroke();
  drawLanternIcon(ctx, bx + 42, by + bh / 2, 1.15);
  drawLanternIcon(ctx, bx + bw - 42, by + bh / 2, 1.15);
  text(ctx, state.chapter.title, bx + bw / 2, by + 48, 28, COLORS.gold, "center", true, SERIF);
  wrap(ctx, state.chapter.objective, bx + 80, by + 76, bw - 160, 14, COLORS.ink, 18, 2);
  ctx.globalAlpha = 1;
}

function drawOverlay(ctx, state, ui) {
  if (!ui.overlay) return;
  ctx.fillStyle = "rgba(6,12,16,0.66)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const bw = 560, bh = 336, bx = (VIEW_W - bw) / 2, by = (VIEW_H - bh) / 2 - 10;
  const grad = ctx.createLinearGradient(bx, by, bx, by + bh);
  grad.addColorStop(0, "rgba(22,40,44,0.98)");
  grad.addColorStop(1, "rgba(12,24,28,0.98)");
  ctx.fillStyle = grad;
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 2.6;
  roundedPath(ctx, bx, by, bw, bh, 16);
  ctx.fill(); ctx.stroke();
  const o = ui.overlay;
  drawLanternIcon(ctx, bx + 54, by + 52, 1.25);
  drawLanternIcon(ctx, bx + bw - 54, by + 52, 1.25);
  text(ctx, o.title, bx + bw / 2, by + 68, 39,
    o.kind === "defeat" ? "#ff9a8a" : COLORS.gold, "center", true, SERIF);
  wrap(ctx, o.message, bx + 60, by + 104, bw - 120, 15.5, COLORS.ink, 21, 3);
  const stats = [
    ["Rounds fought", String(state.round)],
    ["Foes felled", String(state.foesFelled)],
    ["Heroes standing", livingHeroes(state).length + " / 5"],
  ];
  stats.forEach(([label, value], i) => {
    const sy = by + 182 + i * 31;
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    roundedPath(ctx, bx + 80, sy - 21, bw - 160, 27, 6); ctx.fill();
    text(ctx, label, bx + 96, sy, 16, COLORS.dim);
    text(ctx, value, bx + bw - 96, sy, 16, COLORS.ink, "right", true);
  });
  if (o.buttonLabel) {
    const btn = { x: bx + bw / 2 - 150, y: by + bh - 64, w: 300, h: 44 };
    ui.overlayButton = btn;
    const btnGrad = ctx.createLinearGradient(btn.x, btn.y, btn.x, btn.y + btn.h);
    btnGrad.addColorStop(0, "#ffd66e");
    btnGrad.addColorStop(1, "#e0a83a");
    ctx.fillStyle = btnGrad;
    roundedPath(ctx, btn.x, btn.y, btn.w, btn.h, 10); ctx.fill();
    ctx.strokeStyle = "#8a6a1f"; ctx.lineWidth = 1.8; ctx.stroke();
    text(ctx, o.buttonLabel, btn.x + btn.w / 2, btn.y + 29, 17, "#2a1f08", "center", true);
  }
}

export function draw(ctx, state, ui) {
  drawBackground(ctx, ui);
  drawTopBar(ctx, state, ui);
  // Board frame with a wooden rim.
  const frameGrad = ctx.createLinearGradient(BOARD_X, BOARD_Y, BOARD_X, BOARD_Y + ROWS * TILE);
  frameGrad.addColorStop(0, "#3d2f1e");
  frameGrad.addColorStop(1, "#241a10");
  ctx.fillStyle = frameGrad;
  roundedPath(ctx, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(242,193,78,0.4)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.save();
  roundedPath(ctx, BOARD_X, BOARD_Y, COLS * TILE, ROWS * TILE, 6);
  ctx.clip();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTile(ctx, state, x, y, ui);
  }
  drawBoardLighting(ctx, state, ui);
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
  drawEffects(ctx, ui);
  ctx.restore();
  drawFloaters(ctx, ui);
  drawHud(ctx, state, ui);
  text(ctx,
    "Click blue tile: move · Click ringed foe: strike · Q ability · Space wait · Arrows/WASD + Enter · Tab next hero · Esc cancel · M mute",
    BOARD_X, VIEW_H - 8, 12.5, COLORS.dim);
  drawBanner(ctx, state, ui);
  drawOverlay(ctx, state, ui);
  drawEffects(ctx, ui, "lanternburst");
}
