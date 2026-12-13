// All drawing. The board, terrain with readable effects, distinct unit
// silhouettes per class, move/attack/ability overlays, the initiative
// queue, forecast panel, battle log and end-of-chapter overlays.

import {
  VIEW_W, VIEW_H, COLS, ROWS, TILE, BOARD_X, BOARD_Y, HUD_X, HUD_W,
  COLORS, TERRAIN, classOf, tileHash, tileKey,
} from "./config.js";
import { terrainAt, unitAt, currentUnit, livingHeroes, livingEnemies } from "./state.js";

const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "'Segoe UI', system-ui, sans-serif";

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = COLORS.panel;
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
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

function drawBackground(ctx, ui) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, "#0d1b24");
  grad.addColorStop(0.55, "#12262b");
  grad.addColorStop(1, "#0a171c");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Distant lanterns drifting in the dark.
  for (let i = 0; i < 26; i++) {
    const lx = tileHash(i, 7) * VIEW_W;
    const ly = tileHash(i, 13) * 84 + Math.sin(ui.time / 900 + i) * 2;
    ctx.fillStyle = "rgba(242, 193, 78," + (0.12 + tileHash(i, 3) * 0.25) + ")";
    ctx.beginPath();
    ctx.arc(lx, ly, 1.6 + tileHash(i, 5) * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTopBar(ctx, state, ui) {
  text(ctx, "🏮 LANTERNFALL TACTICS", 24, 32, 25, COLORS.gold, "left", true, SERIF);
  const heroes = livingHeroes(state).length;
  const foes = livingEnemies(state).length;
  const info = state.chapter.shortTitle + "   ·   Round " + state.round +
    "   ·   Heroes " + heroes + "   ·   Foes " + foes;
  text(ctx, info, VIEW_W - 24, 30, 16, COLORS.ink, "right", true);

  // Initiative queue: current unit first, gold-highlighted.
  text(ctx, "TURN ORDER", 24, 66, 12, COLORS.dim, "left", true);
  const queueUnits = state.queue
    .map((uid) => state.units.find((u) => u.uid === uid))
    .filter((u) => u && u.alive);
  const areaX = 118, areaW = VIEW_W - 24 - areaX;
  const chipW = Math.min(104, Math.floor(areaW / Math.max(1, queueUnits.length)) - 5);
  queueUnits.forEach((unit, i) => {
    const x = areaX + i * (chipW + 5), y = 44, h = 38;
    const isCurrent = i === 0;
    ctx.fillStyle = isCurrent ? "rgba(242,193,78,0.22)" : "rgba(20,36,40,0.9)";
    ctx.strokeStyle = isCurrent ? COLORS.gold
      : unit.side === "hero" ? COLORS.hero : COLORS.foe;
    ctx.lineWidth = isCurrent ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, chipW, h, 6);
    ctx.fill();
    ctx.stroke();
    const cls = classOf(unit);
    ctx.fillStyle = cls.robe;
    ctx.beginPath();
    ctx.arc(x + 13, y + 15, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = cls.trim;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const label = unit.side === "hero" ? unit.name
      : unit.name.replace("The ", "").replace("Cinder ", "")
        .replace("Ash ", "").replace("Smoke ", "");
    ctx.font = "700 11.5px " + SANS;
    let shown = label;
    while (ctx.measureText(shown).width > chipW - 26 && shown.length > 3) {
      shown = shown.slice(0, -1);
    }
    text(ctx, shown, x + 24, y + 19, 11.5, isCurrent ? "#ffe9b0" : COLORS.ink, "left", true);
    // Mini HP bar.
    const bw = chipW - 12;
    ctx.fillStyle = "#26333a";
    ctx.fillRect(x + 6, y + 27, bw, 5);
    ctx.fillStyle = unit.hp / unit.maxHp > 0.35 ? COLORS.good : COLORS.bad;
    ctx.fillRect(x + 6, y + 27, bw * Math.max(0, unit.hp / unit.maxHp), 5);
  });
}

function drawTile(ctx, state, x, y, ui) {
  const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
  const ch = state.terrain[y][x];
  const h = tileHash(x, y);
  let base;
  if (ch === "~") base = "#1d4e63";
  else if (ch === "#") base = "#4c4a4e";
  else if (ch === "=") base = "#7a5c38";
  else if (ch === "F") base = "#6e5a2e";
  else if (ch === "e") base = "#3a2620";
  else if (ch === "^") base = (x + y) % 2 ? "#5d6e3e" : "#66784a";
  else if (ch === "T") base = (x + y) % 2 ? "#33513a" : "#38573f";
  else base = (x + y) % 2 ? "#47663c" : "#4f7042";
  ctx.fillStyle = base;
  ctx.fillRect(px, py, TILE, TILE);
  // Soft variation blotches.
  ctx.fillStyle = "rgba(255,255,240," + (0.02 + h * 0.05) + ")";
  ctx.beginPath();
  ctx.ellipse(px + 14 + h * 40, py + 16 + tileHash(y, x) * 36, 16, 9, h * 3, 0, Math.PI * 2);
  ctx.fill();

  if (ch === ".") {
    ctx.strokeStyle = "rgba(190,220,150,0.35)";
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) {
      const gx = px + 10 + tileHash(x * 3 + i, y) * 48;
      const gy = py + 14 + tileHash(x, y * 3 + i) * 44;
      ctx.beginPath();
      ctx.moveTo(gx, gy + 5);
      ctx.quadraticCurveTo(gx + 2, gy, gx + 4, gy - 5);
      ctx.stroke();
    }
  } else if (ch === "T") {
    for (const [ox, oy, s] of [[20, 44, 1], [46, 40, 0.85], [33, 52, 0.7]]) {
      const tx = px + ox, ty = py + oy;
      ctx.fillStyle = "#4a3520";
      ctx.fillRect(tx - 2.5 * s, ty - 6 * s, 5 * s, 8 * s);
      for (let layer = 0; layer < 3; layer++) {
        const wHalf = (17 - layer * 4.5) * s;
        const ly = ty - 6 * s - layer * 11 * s;
        ctx.fillStyle = layer % 2 ? "#1f4630" : "#26543a";
        ctx.beginPath();
        ctx.moveTo(tx - wHalf, ly);
        ctx.lineTo(tx + wHalf, ly);
        ctx.lineTo(tx, ly - 15 * s);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (ch === "^") {
    ctx.fillStyle = "rgba(230,235,200,0.20)";
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 54);
    ctx.lineTo(px + 34, py + 14);
    ctx.lineTo(px + 60, py + 54);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.beginPath();
    ctx.moveTo(px + 27, py + 24);
    ctx.lineTo(px + 34, py + 14);
    ctx.lineTo(px + 41, py + 24);
    ctx.lineTo(px + 34, py + 29);
    ctx.closePath();
    ctx.fill();
  } else if (ch === "~") {
    ctx.strokeStyle = "rgba(170,225,245,0.55)";
    ctx.lineWidth = 2;
    for (let row = 0; row < 3; row++) {
      const wy = py + 16 + row * 18;
      const phase = ui.frozen ? 0 : ui.time / 420;
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) {
        const wx = px + 6 + i * 14;
        const off = Math.sin(phase + i * 1.4 + row * 2 + x) * 2.4;
        if (i === 0) ctx.moveTo(wx, wy + off);
        else ctx.lineTo(wx, wy + off);
      }
      ctx.stroke();
    }
  } else if (ch === "=") {
    ctx.fillStyle = "#8a6a40";
    ctx.fillRect(px + 2, py + 8, TILE - 4, TILE - 16);
    ctx.strokeStyle = "#5e4526";
    ctx.lineWidth = 2;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(px + 2 + i * 16, py + 8);
      ctx.lineTo(px + 2 + i * 16, py + TILE - 8);
      ctx.stroke();
    }
    ctx.fillStyle = "#6e5230";
    ctx.fillRect(px + 2, py + 8, TILE - 4, 5);
    ctx.fillRect(px + 2, py + TILE - 13, TILE - 4, 5);
  } else if (ch === "#") {
    ctx.fillStyle = "#5d5a60";
    ctx.fillRect(px + 4, py + 10, TILE - 8, TILE - 14);
    ctx.strokeStyle = "#38363c";
    ctx.lineWidth = 2;
    for (let row = 0; row < 3; row++) {
      const by = py + 10 + row * 17;
      ctx.beginPath();
      ctx.moveTo(px + 4, by + 17);
      ctx.lineTo(px + TILE - 4, by + 17);
      ctx.stroke();
      for (let col = 0; col < 3; col++) {
        const bx = px + 4 + ((col + (row % 2) * 0.5) * (TILE - 8)) / 3;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx, by + 17);
        ctx.stroke();
      }
    }
    ctx.fillStyle = "rgba(255,255,255,0.10)";
    ctx.fillRect(px + 4, py + 10, TILE - 8, 5);
  } else if (ch === "F") {
    const glow = ctx.createRadialGradient(px + 34, py + 34, 4, px + 34, py + 34, 46);
    glow.addColorStop(0, "rgba(255,214,110,0.55)");
    glow.addColorStop(1, "rgba(255,214,110,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(px - 8, py - 8, TILE + 16, TILE + 16);
    ctx.strokeStyle = "#a8832f";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(px + 5, py + 5, TILE - 10, TILE - 10);
    // Lantern post in the corner so the holder stays readable.
    ctx.strokeStyle = "#3a2c14";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px + 56, py + 58);
    ctx.lineTo(px + 56, py + 26);
    ctx.stroke();
    ctx.fillStyle = "#ffd66e";
    ctx.beginPath();
    ctx.roundRect(px + 49, py + 12, 14, 16, 4);
    ctx.fill();
    ctx.strokeStyle = "#8a6a1f";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else if (ch === "e") {
    ctx.strokeStyle = "rgba(255,120,40,0.85)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const sx = px + 10 + tileHash(x + i * 7, y) * 20;
      const sy = py + 14 + i * 18;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 16, sy + 6);
      ctx.lineTo(sx + 30, sy + 2);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(255,160,60," + (ui.frozen ? 0.5 : 0.35 + 0.2 * Math.sin(ui.time / 300 + x + y)) + ")";
    ctx.beginPath();
    ctx.arc(px + 20 + h * 28, py + 20 + tileHash(y, x + 2) * 28, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = "rgba(10,20,16,0.35)";
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

function drawOverlays(ctx, state, ui) {
  const unit = currentUnit(state);
  const heroTurn = unit && unit.side === "hero" && ui.phase === "player" && !state.over;
  if (heroTurn && ui.reachable && !unit.hasMoved && !ui.abilityMode) {
    for (const tile of ui.reachable.values()) {
      if (tile.x === unit.x && tile.y === unit.y) continue;
      const px = BOARD_X + tile.x * TILE, py = BOARD_Y + tile.y * TILE;
      ctx.fillStyle = COLORS.moveFill;
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = COLORS.moveEdge;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
    }
  }
  if (heroTurn && ui.attackTiles && !ui.abilityMode) {
    for (const tile of ui.attackTiles) {
      const px = BOARD_X + tile.x * TILE, py = BOARD_Y + tile.y * TILE;
      ctx.fillStyle = COLORS.atkFill;
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = COLORS.atkEdge;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
    }
  }
  if (heroTurn && ui.abilityMode && ui.abilityTiles) {
    for (const tile of ui.abilityTiles) {
      const px = BOARD_X + tile.x * TILE, py = BOARD_Y + tile.y * TILE;
      ctx.fillStyle = COLORS.abilityFill;
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = COLORS.abilityEdge;
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
    }
  }
  // Dashed path preview.
  if (ui.pathPreview && ui.pathPreview.length > 1) {
    ctx.strokeStyle = "#ffe9b0";
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ui.pathPreview.forEach((tile, i) => {
      const c = tileCenter(tile.x, tile.y);
      if (i === 0) ctx.moveTo(c.px, c.py);
      else ctx.lineTo(c.px, c.py);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Rings on foes that can be struck this turn.
  if (heroTurn && ui.hittable) {
    for (const foe of ui.hittable) {
      const c = tileCenter(foe.x, foe.y);
      ctx.strokeStyle = "#ff5a4a";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(c.px, c.py + 4, 27, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // Keyboard cursor.
  if (ui.cursor && ui.phase === "player") {
    const px = BOARD_X + ui.cursor.x * TILE, py = BOARD_Y + ui.cursor.y * TILE;
    ctx.strokeStyle = "rgba(255,233,176,0.9)";
    ctx.lineWidth = 2.4;
    const len = 13;
    for (const [cx, cy, dx, dy] of [[px + 3, py + 3, 1, 1], [px + TILE - 3, py + 3, -1, 1],
        [px + 3, py + TILE - 3, 1, -1], [px + TILE - 3, py + TILE - 3, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * len, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * len);
      ctx.stroke();
    }
  }
}

function drawUnit(ctx, state, unit, ui) {
  const cls = classOf(unit);
  const anim = ui.unitAnim && ui.unitAnim[unit.uid];
  const gx = anim ? anim.x : unit.x;
  const gy = anim ? anim.y : unit.y;
  const cx = BOARD_X + gx * TILE + TILE / 2;
  const baseY = BOARD_Y + gy * TILE + TILE - 9;
  const dir = unit.side === "hero" ? 1 : -1;
  const boss = !!cls.boss;
  const scale = boss ? 1.22 : unit.cls === "brute" ? 1.12 : 1;
  const bob = ui.frozen ? 0 : Math.sin(ui.time / 480 + unit.uid * 1.7) * 1.3;
  const flash = anim && anim.flash > 0;

  // Shadow + team ring.
  ctx.fillStyle = "rgba(0,0,0,0.32)";
  ctx.beginPath();
  ctx.ellipse(cx, baseY + 3, 19 * scale, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = unit.side === "hero" ? "#5aa2e8" : "#e05a4a";
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(cx, baseY + 3, 21 * scale, 7.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  const current = currentUnit(state);
  if (current && current.uid === unit.uid && !state.over) {
    const pulse = ui.frozen ? 0.75 : 0.55 + 0.3 * Math.sin(ui.time / 260);
    ctx.strokeStyle = "rgba(242,193,78," + pulse + ")";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 3, 26 * scale, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Bouncing marker arrow.
    const ay = baseY - 62 * scale + (ui.frozen ? 0 : Math.sin(ui.time / 240) * 3);
    ctx.fillStyle = COLORS.gold;
    ctx.beginPath();
    ctx.moveTo(cx - 7, ay);
    ctx.lineTo(cx + 7, ay);
    ctx.lineTo(cx, ay + 10);
    ctx.closePath();
    ctx.fill();
  }

  ctx.save();
  ctx.translate(cx, baseY + bob);
  ctx.scale(dir * scale, scale);

  // Cape for the Ashlord, behind everything.
  if (boss) {
    ctx.fillStyle = "#3d1620";
    ctx.beginPath();
    ctx.moveTo(-6, -44);
    ctx.lineTo(-24, 0);
    ctx.lineTo(10, 0);
    ctx.lineTo(6, -40);
    ctx.closePath();
    ctx.fill();
  }
  // Robe / armour body.
  const bodyW = unit.cls === "brute" ? 17 : 13.5;
  ctx.fillStyle = flash ? "#ffffff" : cls.robe;
  ctx.beginPath();
  ctx.moveTo(-bodyW, 0);
  ctx.lineTo(-bodyW + 3, -30);
  ctx.quadraticCurveTo(0, -38, bodyW - 3, -30);
  ctx.lineTo(bodyW, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.4)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Belt + trim.
  ctx.fillStyle = cls.trim;
  ctx.fillRect(-bodyW + 2, -17, (bodyW - 2) * 2, 3.4);
  ctx.fillRect(-1.6, -34, 3.2, 17);
  // Arms.
  ctx.strokeStyle = flash ? "#fff" : cls.robe;
  ctx.lineWidth = 5.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(8, -29);
  ctx.lineTo(15, -19);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-8, -29);
  ctx.lineTo(-14, -20);
  ctx.stroke();
  // Head.
  const skin = unit.side === "hero" ? "#eec39a" : "#c9a189";
  ctx.fillStyle = flash ? "#fff" : skin;
  ctx.beginPath();
  ctx.arc(0, -41, 8.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Eyes.
  ctx.fillStyle = unit.cls === "shade" ? "#ffd66e" : "#26221e";
  ctx.beginPath();
  ctx.arc(3, -41.5, 1.35, 0, Math.PI * 2);
  ctx.arc(-2.4, -41.5, 1.35, 0, Math.PI * 2);
  ctx.fill();

  // Headgear + weapons: the silhouette tells the class at a glance.
  ctx.lineCap = "round";
  if (unit.cls === "vanguard") {
    ctx.fillStyle = "#8fa8bf";
    ctx.beginPath();
    ctx.arc(0, -43.5, 9, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(-9, -45, 18, 3.4);
    // Shield.
    ctx.fillStyle = "#5a7fa8";
    ctx.beginPath();
    ctx.roundRect(-23, -33, 13, 22, 4);
    ctx.fill();
    ctx.strokeStyle = "#d9e6f2";
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-16.5, -31);
    ctx.lineTo(-16.5, -14);
    ctx.moveTo(-21, -24);
    ctx.lineTo(-12, -24);
    ctx.stroke();
    // Sword.
    ctx.strokeStyle = "#e8eef4";
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(14, -20);
    ctx.lineTo(27, -38);
    ctx.stroke();
    ctx.strokeStyle = "#8a6a1f";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(11, -24);
    ctx.lineTo(17, -17);
    ctx.stroke();
  } else if (unit.cls === "lancer") {
    ctx.fillStyle = "#3f9e8f";
    ctx.beginPath();
    ctx.arc(0, -43.5, 9, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = "#f2c14e";
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(-2, -51);
    ctx.quadraticCurveTo(-14, -56, -19, -47);
    ctx.stroke();
    // Long spear.
    ctx.strokeStyle = "#7a5c38";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-8, -8);
    ctx.lineTo(24, -44);
    ctx.stroke();
    ctx.fillStyle = "#e8eef4";
    ctx.beginPath();
    ctx.moveTo(24, -44);
    ctx.lineTo(31, -53);
    ctx.lineTo(28, -41);
    ctx.closePath();
    ctx.fill();
  } else if (unit.cls === "archer") {
    ctx.fillStyle = "#4a6e34";
    ctx.beginPath();
    ctx.arc(0, -42, 9.6, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineTo(8, -34);
    ctx.lineTo(-8, -34);
    ctx.closePath();
    ctx.fill();
    // Bow.
    ctx.strokeStyle = "#7a5c38";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(17, -26, 17, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();
    ctx.strokeStyle = "rgba(240,240,220,0.85)";
    ctx.lineWidth = 1.3;
    const topX = 17 + 17 * Math.cos(-Math.PI * 0.42);
    const topY = -26 + 17 * Math.sin(-Math.PI * 0.42);
    const botY = -26 + 17 * Math.sin(Math.PI * 0.42);
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.lineTo(topX, botY);
    ctx.stroke();
    // Nocked arrow.
    ctx.strokeStyle = "#d8c9a8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(6, -26);
    ctx.lineTo(30, -26);
    ctx.stroke();
    ctx.fillStyle = "#e8eef4";
    ctx.beginPath();
    ctx.moveTo(30, -26);
    ctx.lineTo(24, -29);
    ctx.lineTo(24, -23);
    ctx.closePath();
    ctx.fill();
  } else if (unit.cls === "mage") {
    ctx.fillStyle = "#6e4a9e";
    ctx.beginPath();
    ctx.moveTo(-11, -45);
    ctx.lineTo(11, -45);
    ctx.lineTo(2, -66);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#f2c14e";
    ctx.beginPath();
    ctx.arc(2, -66, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-12, -47, 24, 3.6);
    // Staff with ember orb.
    ctx.strokeStyle = "#5e4526";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(15, -2);
    ctx.lineTo(17, -46);
    ctx.stroke();
    const orbGlow = ctx.createRadialGradient(17, -51, 1, 17, -51, 12);
    orbGlow.addColorStop(0, "rgba(255,190,90,0.95)");
    orbGlow.addColorStop(1, "rgba(255,120,40,0)");
    ctx.fillStyle = orbGlow;
    ctx.beginPath();
    ctx.arc(17, -51, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffb35c";
    ctx.beginPath();
    ctx.arc(17, -51, 4.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (unit.cls === "warden") {
    ctx.strokeStyle = "rgba(255,214,110,0.95)";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, -54, 9, 3.2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#8a6a1f";
    ctx.beginPath();
    ctx.arc(0, -44, 9, Math.PI, 0);
    ctx.fill();
    // Lantern mace.
    ctx.strokeStyle = "#6e5230";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(14, -18);
    ctx.lineTo(21, -34);
    ctx.stroke();
    ctx.fillStyle = "#ffd66e";
    ctx.beginPath();
    ctx.roundRect(15, -47, 12, 14, 3);
    ctx.fill();
    ctx.strokeStyle = "#8a6a1f";
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else if (unit.cls === "husk") {
    ctx.fillStyle = "#5e4238";
    ctx.beginPath();
    ctx.arc(0, -42, 9.6, Math.PI * 0.9, Math.PI * 2.1);
    ctx.lineTo(7, -33);
    ctx.lineTo(-7, -33);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#9a8f84";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(14, -20);
    ctx.lineTo(25, -34);
    ctx.stroke();
  } else if (unit.cls === "spitter") {
    ctx.fillStyle = "#c98a4a";
    ctx.beginPath();
    ctx.ellipse(4, -16, 10, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffb35c";
    for (const [ox, oy] of [[-2, -22], [8, -26], [11, -13]]) {
      ctx.beginPath();
      ctx.arc(ox, oy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#7a4a26";
    ctx.beginPath();
    ctx.arc(0, -44, 8.6, Math.PI, 0);
    ctx.fill();
  } else if (unit.cls === "brute") {
    ctx.fillStyle = "#4c343c";
    ctx.beginPath();
    ctx.arc(0, -43.5, 9.4, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = "#d8c9a8";
    ctx.lineWidth = 3.4;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 8, -47);
      ctx.quadraticCurveTo(s * 16, -52, s * 15, -42);
      ctx.stroke();
    }
    ctx.strokeStyle = "#5e4526";
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(14, -18);
    ctx.lineTo(24, -38);
    ctx.stroke();
    ctx.fillStyle = "#6e6a70";
    ctx.beginPath();
    ctx.roundRect(17, -50, 15, 15, 3);
    ctx.fill();
    ctx.strokeStyle = "#3d3a40";
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else if (unit.cls === "shade") {
    ctx.fillStyle = "#33334c";
    ctx.beginPath();
    ctx.arc(0, -42, 9.4, Math.PI * 0.85, Math.PI * 2.15);
    ctx.lineTo(6, -32);
    ctx.lineTo(-6, -32);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#c2c2e0";
    ctx.lineWidth = 2.8;
    for (const [hx, hy, tx2, ty2] of [[15, -19, 26, -30], [-14, -20, -25, -31]]) {
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(tx2, ty2);
      ctx.stroke();
    }
  } else if (boss) {
    // Crown.
    ctx.fillStyle = "#f2c14e";
    ctx.beginPath();
    ctx.moveTo(-9, -47);
    ctx.lineTo(-9, -56);
    ctx.lineTo(-4.5, -50);
    ctx.lineTo(0, -58);
    ctx.lineTo(4.5, -50);
    ctx.lineTo(9, -56);
    ctx.lineTo(9, -47);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#a87c1a";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Crownfire blade.
    ctx.strokeStyle = "#ffb35c";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(15, -20);
    ctx.lineTo(29, -42);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,120,40,0.55)";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(19, -26);
    ctx.lineTo(29, -42);
    ctx.stroke();
  }
  ctx.restore();

  // HP bar with number, always readable.
  const barW = 42, barX = cx - 30, barY = BOARD_Y + gy * TILE + 4;
  ctx.fillStyle = "rgba(8,14,16,0.78)";
  ctx.beginPath();
  ctx.roundRect(barX - 2, barY - 2, barW + 24, 13, 4);
  ctx.fill();
  ctx.fillStyle = "#2a363c";
  ctx.fillRect(barX, barY, barW, 7);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? "#69c86e" : frac > 0.28 ? "#e8b64a" : "#e05a4a";
  ctx.fillRect(barX, barY, barW * frac, 7);
  text(ctx, String(Math.max(0, unit.hp)), barX + barW + 4, barY + 8, 11.5,
    "#ffffff", "left", true);
  if (unit.burnTurns > 0) {
    text(ctx, "🔥", cx + 22, barY + 22, 13, "#ffb35c", "center");
  }
  if (unit.side === "hero" && unit.cooldown === 0 && classOf(unit).ability) {
    ctx.fillStyle = COLORS.gold;
    ctx.beginPath();
    ctx.arc(cx - 24, barY + 16, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHud(ctx, state, ui) {
  const x = HUD_X, w = HUD_W;
  // Objective.
  panel(ctx, x, 88, w, 58);
  text(ctx, "🎯 OBJECTIVE", x + 14, 108, 13, COLORS.gold, "left", true);
  wrap(ctx, state.chapter.objective, x + 14, 126, w - 28, 13.5, COLORS.ink, 16, 2);

  // Unit card: hovered unit if any, else the acting unit.
  const unit = ui.inspectUnit || currentUnit(state);
  panel(ctx, x, 154, w, 122);
  if (unit) {
    const cls = classOf(unit);
    const sideColor = unit.side === "hero" ? "#8fc3f2" : "#ff9a8a";
    text(ctx, unit.name, x + 14, 180, 20, sideColor, "left", true, SERIF);
    text(ctx, cls.name + " · " + cls.weapon + (unit.side === "hero" ? " · Lv" + unit.level : ""),
      x + 14, 199, 13, COLORS.dim);
    // HP bar.
    ctx.fillStyle = "#26333a";
    ctx.fillRect(x + 14, 207, w - 110, 11);
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = frac > 0.5 ? "#69c86e" : frac > 0.28 ? "#e8b64a" : "#e05a4a";
    ctx.fillRect(x + 14, 207, (w - 110) * frac, 11);
    text(ctx, "HP " + Math.max(0, unit.hp) + " / " + unit.maxHp,
      x + w - 14, 217, 14, COLORS.ink, "right", true);
    const range = unit.minRange === unit.maxRange ? String(unit.minRange)
      : unit.minRange + "-" + unit.maxRange;
    const stats = "ATK " + unit.atk + "   DEF " + unit.def + "   SPD " + unit.spd +
      "   MOVE " + unit.move + "   RNG " + range + "   CRIT " + unit.crit + "%";
    text(ctx, stats, x + 14, 238, 14.5, COLORS.ink, "left", true);
    if (unit.side === "hero" && cls.ability) {
      const ready = unit.cooldown === 0;
      text(ctx, "★ " + cls.ability.name + (ready ? " — READY" : " — in " + unit.cooldown + " turns"),
        x + 14, 258, 13.5, ready ? COLORS.gold : COLORS.dim, "left", true);
      wrap(ctx, cls.ability.text, x + 150, 258, w - 164, 11.5, COLORS.dim, 14, 2);
    } else {
      const terr = terrainAt(state, unit.x, unit.y);
      text(ctx, "Standing on " + terr.name, x + 14, 258, 13, COLORS.dim);
    }
  }

  // Forecast / terrain panel.
  panel(ctx, x, 284, w, 168);
  if (ui.abilityInfo) {
    const info = ui.abilityInfo;
    text(ctx, "★ ABILITY TARGETING", x + 14, 306, 13, COLORS.gold, "left", true);
    text(ctx, info.legal ? "Click to unleash · Esc cancels" : "Not a legal target",
      x + w - 14, 306, 12, info.legal ? COLORS.good : COLORS.bad, "right", true);
    text(ctx, info.unit.name + " — " + info.ability.name, x + 14, 330, 18,
      COLORS.ink, "left", true);
    wrap(ctx, info.ability.text, x + 14, 350, w - 28, 13.5, COLORS.dim, 16, 2);
    if (info.caught.length) {
      text(ctx, "Caught in the gold area:", x + 14, 392, 14, "#ffd66e", "left", true);
      info.caught.slice(0, 3).forEach((foe, i) => {
        text(ctx, "• " + foe.name + " — HP " + foe.hp + "/" + foe.maxHp,
          x + 24, 412 + i * 17, 13.5, "#ff9a8a");
      });
    } else {
      text(ctx, info.legal ? "No foe in the gold area yet — aim again."
        : "Aim within range; the gold area shows the effect.",
        x + 14, 392, 14, COLORS.dim);
    }
  } else if (ui.forecastInfo) {
    const { attacker, defender, fc, moveNote } = ui.forecastInfo;
    text(ctx, "⚔ COMBAT FORECAST", x + 14, 306, 13, COLORS.gold, "left", true);
    text(ctx, attacker.name + "  →  " + defender.name, x + 14, 330, 17, COLORS.ink, "left", true);
    if (moveNote) text(ctx, moveNote, x + 14, 348, 12.5, "#8fc3f2");
    const a = fc.attack;
    const dmgText = a.strikes > 1 ? a.damage + " x2" : String(a.damage);
    text(ctx, "DMG " + dmgText, x + 14, 374, 19, "#ffd66e", "left", true);
    text(ctx, "HIT " + a.hit + "%", x + 140, 374, 19, COLORS.ink, "left", true);
    text(ctx, "CRIT " + a.crit + "%", x + 256, 374, 19, COLORS.ink, "left", true);
    let ly = 394;
    if (a.lethal) {
      ctx.fillStyle = "rgba(200,50,40,0.85)";
      ctx.beginPath();
      ctx.roundRect(x + 14, ly - 15, 118, 21, 5);
      ctx.fill();
      text(ctx, "☠ LETHAL", x + 24, ly, 15, "#ffffff", "left", true);
      text(ctx, defender.name + " HP " + defender.hp + " on " + a.defTerrainName,
        x + 142, ly, 13, COLORS.dim);
      ly += 22;
    } else {
      text(ctx, defender.name + " HP " + defender.hp + " · on " + a.defTerrainName,
        x + 14, ly, 13, COLORS.dim);
      ly += 20;
    }
    if (fc.counter) {
      const c = fc.counter;
      const cDmg = c.strikes > 1 ? c.damage + " x2" : String(c.damage);
      text(ctx, "Counter: DMG " + cDmg + " · HIT " + c.hit + "% · CRIT " + c.crit + "%",
        x + 14, ly, 14, "#ff9a8a", "left", true);
    } else {
      text(ctx, "Counter: none — safe strike", x + 14, ly, 14, COLORS.good, "left", true);
    }
    ly += 20;
    const notes = a.notes.concat(fc.counter ? [] : []);
    if (notes.length) wrap(ctx, notes.join(" · "), x + 14, ly, w - 28, 12.5, COLORS.dim, 15, 2);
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
    ctx.fillStyle = btn.active ? "rgba(242,193,78,0.35)"
      : btn.enabled ? "rgba(38,66,72,0.95)" : "rgba(24,36,40,0.8)";
    ctx.strokeStyle = btn.active ? COLORS.gold : btn.enabled ? "#5a7d74" : "#33454a";
    ctx.lineWidth = btn.active ? 2.4 : 1.5;
    ctx.beginPath();
    ctx.roundRect(btn.x, btn.y, btn.w, btn.h, 7);
    ctx.fill();
    ctx.stroke();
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
    ctx.beginPath();
    ctx.arc(x + 18, 626 + i * 15.5 - 4, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = "12.5px " + SANS;
    let shown = entry.text;
    while (ctx.measureText(shown).width > w - 48 && shown.length > 8) {
      shown = shown.slice(0, -1);
    }
    if (shown !== entry.text) shown = shown.slice(0, -1) + "…";
    text(ctx, shown, x + 28, 626 + i * 15.5, 12.5, color);
  });
}

function drawFloaters(ctx, ui) {
  for (const floater of ui.floaters) {
    const c = tileCenter(floater.x, floater.y);
    const rise = floater.t * 46;
    const alpha = Math.max(0, 1 - floater.t * 0.85);
    ctx.globalAlpha = alpha;
    const size = floater.crit ? 30 : floater.label === "MISS" ? 17 : 23;
    ctx.font = "800 " + size + "px " + SANS;
    ctx.textAlign = "center";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(0,0,0,0.75)";
    const label = floater.crit ? "CRIT!" : floater.label;
    ctx.strokeText(label, c.px, c.py - 26 - rise);
    ctx.fillStyle = floater.color;
    ctx.fillText(label, c.px, c.py - 26 - rise);
    ctx.globalAlpha = 1;
  }
}

function drawBanner(ctx, state, ui) {
  if (!ui.banner) return;
  const alpha = ui.frozen ? 1 : Math.min(1, ui.banner.t * 3) *
    Math.max(0, 1 - Math.max(0, ui.banner.t - 0.72) * 3.4);
  if (alpha <= 0) return;
  ctx.globalAlpha = alpha;
  const bw = 620, bh = 108, bx = BOARD_X + (COLS * TILE - bw) / 2, by = 300;
  ctx.fillStyle = "rgba(10,20,24,0.9)";
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 12);
  ctx.fill();
  ctx.stroke();
  text(ctx, state.chapter.title, bx + bw / 2, by + 46, 27, COLORS.gold, "center", true, SERIF);
  wrap(ctx, state.chapter.objective, bx + 35, by + 74, bw - 70, 14, COLORS.ink, 18, 2);
  ctx.globalAlpha = 1;
}

function drawOverlay(ctx, state, ui) {
  if (!ui.overlay) return;
  ctx.fillStyle = "rgba(6,12,16,0.72)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const bw = 560, bh = 330, bx = (VIEW_W - bw) / 2, by = (VIEW_H - bh) / 2 - 10;
  ctx.fillStyle = "rgba(14,28,32,0.97)";
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 16);
  ctx.fill();
  ctx.stroke();
  const o = ui.overlay;
  text(ctx, o.title, bx + bw / 2, by + 66, 38,
    o.kind === "defeat" ? "#ff9a8a" : COLORS.gold, "center", true, SERIF);
  wrap(ctx, o.message, bx + 50, by + 102, bw - 100, 15.5, COLORS.ink, 21, 3);
  const stats = [
    ["Rounds fought", String(state.round)],
    ["Foes felled", String(state.foesFelled)],
    ["Heroes standing", livingHeroes(state).length + " / 5"],
  ];
  stats.forEach(([label, value], i) => {
    const sy = by + 178 + i * 30;
    text(ctx, label, bx + 90, sy, 16, COLORS.dim);
    text(ctx, value, bx + bw - 90, sy, 16, COLORS.ink, "right", true);
  });
  if (o.buttonLabel) {
    const btn = { x: bx + bw / 2 - 150, y: by + bh - 64, w: 300, h: 44 };
    ui.overlayButton = btn;
    ctx.fillStyle = "rgba(242,193,78,0.9)";
    ctx.beginPath();
    ctx.roundRect(btn.x, btn.y, btn.w, btn.h, 9);
    ctx.fill();
    text(ctx, o.buttonLabel, btn.x + btn.w / 2, btn.y + 29, 17, "#2a1f08", "center", true);
  }
}

export function draw(ctx, state, ui) {
  drawBackground(ctx, ui);
  drawTopBar(ctx, state, ui);
  // Board frame.
  ctx.fillStyle = "#0c1a1e";
  ctx.beginPath();
  ctx.roundRect(BOARD_X - 6, BOARD_Y - 6, COLS * TILE + 12, ROWS * TILE + 12, 10);
  ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTile(ctx, state, x, y, ui);
  }
  drawOverlays(ctx, state, ui);
  const sorted = state.units.filter((u) => u.alive)
    .sort((a, b) => a.y - b.y);
  for (const unit of sorted) drawUnit(ctx, state, unit, ui);
  drawFloaters(ctx, ui);
  drawHud(ctx, state, ui);
  text(ctx,
    "Click blue tile: move · Click ringed foe: strike · Q ability · Space wait · Arrows/WASD + Enter · Tab next hero · Esc cancel · M mute",
    BOARD_X, VIEW_H - 8, 12.5, COLORS.dim);
  drawBanner(ctx, state, ui);
  drawOverlay(ctx, state, ui);
}
