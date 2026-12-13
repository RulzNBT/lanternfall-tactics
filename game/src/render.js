// render.js — all drawing: board, terrain art, unit silhouettes, overlays, HUD panels.
// One job: make the whole game readable at a glance, in play and in a screenshot.
import { COLS, ROWS, TILE, BOARD_X, BOARD_Y, PANEL_X, CLASSES, TERRAIN, PALETTE } from './config.js';
import { currentUnit, unitAt, terrainAt, alive } from './state.js';
import { forecast, canCounter } from './combat.js';

const hash = (x, y, n) => { let h = (x * 374761393 + y * 668265263 + n * 974634) >>> 0; h = (h ^ (h >> 13)) * 1274126177 >>> 0; return ((h ^ (h >> 16)) >>> 0) / 4294967295; };
export const tileCenter = (x, y) => ({ cx: BOARD_X + x * TILE + TILE / 2, cy: BOARD_Y + y * TILE + TILE / 2 });

function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
function text(c, str, x, y, size = 14, color = PALETTE.text, align = 'left', bold = false) {
  c.fillStyle = color; c.font = `${bold ? '700 ' : ''}${size}px Georgia, 'Times New Roman', serif`;
  c.textAlign = align; c.textBaseline = 'middle'; c.fillText(str, x, y);
}

export function getButtons(s) {
  const u = currentUnit(s);
  const human = u && u.side === 'player' && !s.result;
  const ab = u ? CLASSES[u.cls].ability : null;
  return [
    { id: 'ability', x: PANEL_X + 16, y: 468, w: 178, h: 42, enabled: !!(human && u.cd === 0),
      label: ab ? `✦ ${ab.name}${u.cd ? ` (${u.cd})` : ''}` : '✦ Ability' },
    { id: 'wait', x: PANEL_X + 206, y: 468, w: 162, h: 42, enabled: !!human, label: 'Wait  [Space]' },
    { id: 'undo', x: PANEL_X + 16, y: 518, w: 178, h: 34, enabled: !!(human && s.movedFrom), label: '↩ Undo move' },
    { id: 'mute', x: PANEL_X + 206, y: 518, w: 78, h: 34, enabled: true, label: s.muted ? 'Muted' : 'Sound' },
    { id: 'restart', x: PANEL_X + 292, y: 518, w: 76, h: 34, enabled: true, label: 'Restart' },
  ];
}

export function render(c, s, view) {
  const W = 1280, H = 720;
  const grad = c.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#0d1830'); grad.addColorStop(1, '#070d1a');
  c.fillStyle = grad; c.fillRect(0, 0, W, H);
  c.save();
  if (s.shake > 0) c.translate((hash(1, 2, s.time * 60 | 0) - 0.5) * 8 * s.shake * 4, (hash(3, 4, s.time * 60 | 0) - 0.5) * 8 * s.shake * 4);
  drawTopBar(c, s);
  drawBoard(c, s, view);
  drawPanel(c, s, view);
  drawFloaters(c, s);
  if (s.bannerT > 0 && !s.result) drawBanner(c, s);
  if (s.result) drawResult(c, s);
  c.restore();
}

function drawTopBar(c, s) {
  text(c, '🏮 LANTERNFALL TACTICS', 24, 26, 24, PALETTE.gold, 'left', true);
  text(c, s.title, 24, 54, 14, PALETTE.dim);
  text(c, `ROUND ${s.round}`, 700, 26, 16, PALETTE.text, 'center', true);
  text(c, `Enemies left: ${alive(s, 'enemy').length}   •   Heroes standing: ${alive(s, 'player').length}`, 700, 54, 13, PALETTE.dim, 'center');
  // Initiative queue: who acts, in order, current first and gold.
  const queue = s.queue.slice(s.turnPos).map(id => s.units.find(u => u.id === id)).filter(u => u && !u.dead);
  text(c, 'TURN ORDER', 880, 18, 11, PALETTE.dim, 'left', true);
  queue.slice(0, 9).forEach((u, i) => {
    const x = 880 + i * 42, y = 30;
    c.fillStyle = i === 0 ? '#3a2c07' : '#16233d'; rr(c, x, y, 38, 38, 7); c.fill();
    c.strokeStyle = i === 0 ? PALETTE.gold : (u.side === 'player' ? '#2563eb' : '#dc2626');
    c.lineWidth = i === 0 ? 2.5 : 1.5; rr(c, x, y, 38, 38, 7); c.stroke();
    drawUnitFigure(c, u, x + 19, y + 21, 0.42, s.time);
    if (i === 0) text(c, '▼', x + 19, y - 6, 10, PALETTE.gold, 'center', true);
  });
}

function drawBoard(c, s, view) {
  c.fillStyle = '#0a1425'; rr(c, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 12); c.fill();
  c.strokeStyle = PALETTE.panelEdge; c.lineWidth = 2; rr(c, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 12); c.stroke();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTerrain(c, s, x, y);
  drawOverlays(c, s, view);
  const units = s.units.filter(u => !u.dead).sort((a, b) => a.py - b.py);
  for (const u of units) drawUnit(c, s, u);
  // Cursor
  const { cx, cy } = tileCenter(s.cursor.x, s.cursor.y);
  c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 2;
  c.strokeRect(cx - TILE / 2 + 3, cy - TILE / 2 + 3, TILE - 6, TILE - 6);
  text(c, 'Click a blue tile to move • click a red-ringed foe to strike • hover a foe for the forecast • Tab: next hero • Arrows+Enter work too',
    BOARD_X, BOARD_Y + ROWS * TILE + 15, 12, PALETTE.dim);
}

function drawTerrain(c, s, x, y) {
  const ch = s.grid[y][x], px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
  const base = { '.': (x + y) % 2 ? '#2e5d3a' : '#356b42', 'F': '#1e4630', 'H': '#8a7648', '~': '#1d4e7a',
    '=': '#7a5a36', '#': '#4b5563', 'O': '#6b5a3e', 'e': '#3a2320' }[ch];
  c.fillStyle = base; c.fillRect(px, py, TILE, TILE);
  c.strokeStyle = 'rgba(0,0,0,0.28)'; c.lineWidth = 1; c.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  for (let i = 0; i < 5; i++) { // deterministic speckle texture
    c.fillStyle = `rgba(${ch === '~' ? '160,210,255' : '0,0,0'},${0.10 + hash(x, y, i) * 0.12})`;
    c.beginPath(); c.ellipse(px + 8 + hash(x, y, i + 9) * 52, py + 8 + hash(x, y, i + 20) * 52, 3 + hash(x, y, i + 30) * 5, 2, 0, 0, 7); c.fill();
  }
  const cx = px + TILE / 2, cy = py + TILE / 2;
  if (ch === 'F') for (const [ox, oy, sc] of [[-16, 8, 1], [14, 10, 0.85], [0, -6, 1.15]]) drawPine(c, cx + ox, cy + oy, sc);
  else if (ch === 'H') { c.strokeStyle = 'rgba(60,44,18,0.8)'; c.lineWidth = 2.5;
    for (const r of [10, 18, 26]) { c.beginPath(); c.arc(cx, cy + 12, r, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); }
    c.fillStyle = '#c9b078'; c.beginPath(); c.moveTo(cx - 7, cy - 8); c.lineTo(cx, cy - 20); c.lineTo(cx + 7, cy - 8); c.closePath(); c.fill(); }
  else if (ch === '~') { c.strokeStyle = 'rgba(190,225,255,0.75)'; c.lineWidth = 2;
    for (let i = 0; i < 3; i++) { const wy = py + 16 + i * 18, off = Math.sin(s.time * 2 + x + i) * 3;
      c.beginPath(); c.moveTo(px + 8 + off, wy); c.quadraticCurveTo(px + 24 + off, wy - 6, px + 40 + off, wy);
      c.quadraticCurveTo(px + 52 + off, wy + 5, px + 60 + off, wy); c.stroke(); } }
  else if (ch === '=') { c.fillStyle = '#966f42'; for (let i = 0; i < 4; i++) c.fillRect(px + 3, py + 6 + i * 16, TILE - 6, 11);
    c.fillStyle = '#5f4426'; c.fillRect(px + 6, py, 5, TILE); c.fillRect(px + TILE - 11, py, 5, TILE); }
  else if (ch === '#') { c.fillStyle = '#6b7280'; c.fillRect(px + 6, py + 10, TILE - 12, TILE - 16);
    c.strokeStyle = '#374151'; c.lineWidth = 2;
    for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(px + 6, py + 26 + i * 14); c.lineTo(px + TILE - 6, py + 26 + i * 14); c.stroke(); }
    c.beginPath(); c.moveTo(px + 24, py + 10); c.lineTo(px + 20, py + 34); c.lineTo(px + 30, py + 52); c.stroke(); }
  else if (ch === 'O') { c.fillStyle = '#8a7648'; c.fillRect(px + 8, py + 14, TILE - 16, TILE - 20);
    c.fillStyle = '#a68d55'; for (let i = 0; i < 4; i++) c.fillRect(px + 8 + i * 14, py + 6, 9, 12);
    const glow = c.createRadialGradient(cx, cy - 6, 2, cx, cy - 6, 30);
    glow.addColorStop(0, 'rgba(251,191,36,0.85)'); glow.addColorStop(1, 'rgba(251,191,36,0)');
    c.fillStyle = glow; c.beginPath(); c.arc(cx, cy - 6, 30, 0, 7); c.fill();
    text(c, '🏮', cx, cy - 4, 22, '#fff', 'center'); }
  else if (ch === 'e') { c.strokeStyle = `rgba(249,115,22,${0.65 + Math.sin(s.time * 5 + x * 3 + y) * 0.3})`; c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(px + 10, py + 48); c.lineTo(px + 26, py + 32); c.lineTo(px + 38, py + 42); c.lineTo(px + 54, py + 22); c.stroke();
    text(c, '🔥', cx + 14, cy + 12, 15, '#fff', 'center'); }
}
function drawPine(c, x, y, sc) {
  c.fillStyle = '#4a3220'; c.fillRect(x - 2.5 * sc, y + 8 * sc, 5 * sc, 9 * sc);
  c.fillStyle = '#14532d';
  for (let i = 0; i < 3; i++) { const w = (17 - i * 4) * sc, ty = y + 10 * sc - i * 11 * sc;
    c.beginPath(); c.moveTo(x - w, ty); c.lineTo(x, ty - 15 * sc); c.lineTo(x + w, ty); c.closePath(); c.fill(); }
  c.fillStyle = 'rgba(134,239,172,0.5)';
  c.beginPath(); c.moveTo(x, y - 24 * sc); c.lineTo(x + 5 * sc, y - 12 * sc); c.lineTo(x, y - 12 * sc); c.closePath(); c.fill();
}

function drawOverlays(c, s, view) {
  if (!view || s.result) return;
  const u = currentUnit(s);
  if (view.abilityTiles) for (const t of view.abilityTiles) {
    c.fillStyle = 'rgba(251,191,36,0.45)'; c.fillRect(BOARD_X + t.x * TILE + 2, BOARD_Y + t.y * TILE + 2, TILE - 4, TILE - 4);
    c.strokeStyle = PALETTE.gold; c.lineWidth = 2; c.strokeRect(BOARD_X + t.x * TILE + 3, BOARD_Y + t.y * TILE + 3, TILE - 6, TILE - 6);
  }
  if (view.moveTiles) for (const t of view.moveTiles.values()) {
    if (u && t.x === u.x && t.y === u.y) continue;
    c.fillStyle = 'rgba(56,189,248,0.34)'; c.fillRect(BOARD_X + t.x * TILE + 2, BOARD_Y + t.y * TILE + 2, TILE - 4, TILE - 4);
    c.fillStyle = 'rgba(186,230,253,0.9)'; c.beginPath();
    c.arc(BOARD_X + t.x * TILE + TILE / 2, BOARD_Y + t.y * TILE + TILE / 2, 3.5, 0, 7); c.fill();
  }
  if (view.attackTiles) for (const t of view.attackTiles) {
    const target = unitAt(s, t.x, t.y);
    if (target && u && target.side !== u.side) {
      c.strokeStyle = '#ef4444'; c.lineWidth = 3;
      c.strokeRect(BOARD_X + t.x * TILE + 4, BOARD_Y + t.y * TILE + 4, TILE - 8, TILE - 8);
      text(c, '⚔', BOARD_X + t.x * TILE + TILE - 11, BOARD_Y + t.y * TILE + 12, 15, '#fecaca', 'center', true);
    } else if (!target) {
      c.fillStyle = 'rgba(248,113,113,0.30)'; c.fillRect(BOARD_X + t.x * TILE + 2, BOARD_Y + t.y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  if (view.path && view.path.length > 1) {
    c.strokeStyle = '#fde68a'; c.lineWidth = 4; c.setLineDash([2, 7]); c.lineCap = 'round';
    c.beginPath();
    view.path.forEach((p, i) => { const { cx, cy } = tileCenter(p.x, p.y); i ? c.lineTo(cx, cy) : c.moveTo(cx, cy); });
    c.stroke(); c.setLineDash([]);
  }
}

function drawUnit(c, s, u) {
  const { cx, cy } = tileCenter(u.px, u.py);
  const cur = currentUnit(s);
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(cx, cy + 24, 21, 7, 0, 0, 7); c.fill();
  c.strokeStyle = u.side === 'player' ? '#38bdf8' : '#ef4444'; c.lineWidth = 2.5;
  c.beginPath(); c.ellipse(cx, cy + 24, 23, 8, 0, 0, 7); c.stroke();
  if (cur && cur.id === u.id && !s.result) {
    const pulse = 26 + Math.sin(s.time * 5) * 3;
    c.strokeStyle = PALETTE.gold; c.lineWidth = 3;
    c.beginPath(); c.ellipse(cx, cy + 24, pulse, pulse * 0.34, 0, 0, 7); c.stroke();
    text(c, '▼', cx, cy - 46 + Math.sin(s.time * 5) * 3, 16, PALETTE.gold, 'center', true);
  }
  drawUnitFigure(c, u, cx, cy, u.cls === 'brute' || u.cls === 'ashlord' ? 1.18 : 1, s.time);
  if (u.flash > 0) { c.fillStyle = `rgba(255,80,80,${u.flash})`; c.beginPath(); c.arc(cx, cy, 26, 0, 7); c.fill(); }
  // HP bar + numbers: consistent everywhere.
  const w = 46, pct = Math.max(0, u.hp / u.maxHp);
  c.fillStyle = 'rgba(5,10,20,0.85)'; rr(c, cx - w / 2 - 1, cy + 27, w + 2, 11, 3); c.fill();
  c.fillStyle = pct > 0.5 ? '#4ade80' : pct > 0.25 ? '#facc15' : '#ef4444';
  if (pct > 0) { rr(c, cx - w / 2, cy + 28, w * pct, 9, 3); c.fill(); }
  text(c, `${u.hp}`, cx, cy + 32.5, 10, '#fff', 'center', true);
  if (u.burn > 0) text(c, '🔥', cx + 24, cy - 18, 13, '#fff', 'center');
}

/** Distinct silhouette per class: weapon, headgear and body shape all differ. */
export function drawUnitFigure(c, u, cx, cy, sc = 1, time = 0) {
  const cls = CLASSES[u.cls], bob = Math.sin(time * 3 + u.id * 1.7) * 1.6 * sc;
  c.save(); c.translate(cx, cy + bob); c.scale(sc, sc);
  if (u.cls === 'shade') c.globalAlpha = 0.82;
  // cloak / body
  c.fillStyle = cls.color;
  c.beginPath(); c.moveTo(-13, 22); c.quadraticCurveTo(-15, -6, -7, -14); c.lineTo(7, -14);
  c.quadraticCurveTo(15, -6, 13, 22); c.quadraticCurveTo(0, 27, -13, 22); c.closePath(); c.fill();
  c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(-13, 12, 26, 5);
  c.fillStyle = cls.trim; c.fillRect(-7, -14, 14, 4);
  // head
  c.fillStyle = u.side === 'enemy' ? '#c9a189' : '#f2c79b';
  c.beginPath(); c.arc(0, -20, 8.5, 0, 7); c.fill();
  c.fillStyle = '#1f2937'; c.beginPath(); c.arc(-3, -20, 1.4, 0, 7); c.arc(3, -20, 1.4, 0, 7); c.fill();
  const steel = '#dbe4f0', wood = '#8a5a33';
  if (u.cls === 'vanguard') {
    c.fillStyle = steel; c.beginPath(); c.arc(0, -23, 9, Math.PI, 0); c.fill();
    c.fillStyle = '#dc2626'; c.fillRect(-2, -38, 4, 9);
    c.fillStyle = '#2563eb'; rr(c, -24, -8, 13, 24, 4); c.fill();
    c.strokeStyle = PALETTE.gold; c.lineWidth = 2; rr(c, -24, -8, 13, 24, 4); c.stroke();
    text(c, '🏮', -17.5, 4, 11, '#fff', 'center');
    c.strokeStyle = steel; c.lineWidth = 4; c.beginPath(); c.moveTo(13, 8); c.lineTo(24, -16); c.stroke();
    c.strokeStyle = PALETTE.gold; c.lineWidth = 3; c.beginPath(); c.moveTo(9, 3); c.lineTo(17, 7); c.stroke();
  } else if (u.cls === 'lancer') {
    c.fillStyle = steel; c.beginPath(); c.moveTo(-8, -24); c.lineTo(0, -40); c.lineTo(8, -24); c.closePath(); c.fill();
    c.strokeStyle = wood; c.lineWidth = 3.5; c.beginPath(); c.moveTo(-16, 20); c.lineTo(20, -30); c.stroke();
    c.fillStyle = steel; c.beginPath(); c.moveTo(20, -38); c.lineTo(25, -27); c.lineTo(16, -27); c.closePath(); c.fill();
    c.fillStyle = '#06b6d4'; c.beginPath(); c.moveTo(14, -24); c.lineTo(24, -18); c.lineTo(13, -14); c.closePath(); c.fill();
  } else if (u.cls === 'archer') {
    c.fillStyle = '#166534'; c.beginPath(); c.arc(0, -21, 10.5, Math.PI * 0.95, Math.PI * 2.05); c.lineTo(9, -12); c.lineTo(-9, -12); c.closePath(); c.fill();
    c.strokeStyle = wood; c.lineWidth = 3.5; c.beginPath(); c.arc(16, -2, 17, -1.25, 1.25); c.stroke();
    c.strokeStyle = '#e5e7eb'; c.lineWidth = 1.2; c.beginPath();
    c.moveTo(16 + Math.cos(-1.25) * 17, -2 + Math.sin(-1.25) * 17); c.lineTo(16 + Math.cos(1.25) * 17, -2 + Math.sin(1.25) * 17); c.stroke();
    c.strokeStyle = '#fde68a'; c.lineWidth = 2; c.beginPath(); c.moveTo(2, -2); c.lineTo(30, -2); c.stroke();
  } else if (u.cls === 'pyre') {
    c.fillStyle = '#7c2d12'; c.beginPath(); c.moveTo(-11, -24); c.lineTo(2, -44); c.lineTo(11, -24); c.closePath(); c.fill();
    c.fillStyle = '#9a3412'; c.beginPath(); c.ellipse(0, -23, 13, 3.5, 0, 0, 7); c.fill();
    c.strokeStyle = wood; c.lineWidth = 3.5; c.beginPath(); c.moveTo(15, 20); c.lineTo(19, -26); c.stroke();
    const glow = c.createRadialGradient(19, -31, 1, 19, -31, 13);
    glow.addColorStop(0, '#fff7cc'); glow.addColorStop(0.4, '#fb923c'); glow.addColorStop(1, 'rgba(249,115,22,0)');
    c.fillStyle = glow; c.beginPath(); c.arc(19, -31, 13, 0, 7); c.fill();
  } else if (u.cls === 'warden') {
    c.strokeStyle = PALETTE.gold; c.lineWidth = 2.5; c.beginPath(); c.ellipse(0, -33, 9, 3.2, 0, 0, 7); c.stroke();
    c.strokeStyle = wood; c.lineWidth = 3.5; c.beginPath(); c.moveTo(13, 12); c.lineTo(21, -12); c.stroke();
    c.fillStyle = PALETTE.gold; c.beginPath(); c.arc(22, -16, 7, 0, 7); c.fill();
    c.fillStyle = '#fff7cc'; c.beginPath(); c.arc(20, -18, 2.5, 0, 7); c.fill();
    text(c, '✚', 0, 4, 15, '#ffffff', 'center', true);
  } else if (u.cls === 'husk') {
    c.strokeStyle = '#450a0a'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(-7, -27); c.quadraticCurveTo(-15, -34, -13, -40); c.stroke();
    c.beginPath(); c.moveTo(7, -27); c.quadraticCurveTo(15, -34, 13, -40); c.stroke();
    c.fillStyle = '#fbbf24'; c.beginPath(); c.arc(-3, -20, 1.8, 0, 7); c.arc(3, -20, 1.8, 0, 7); c.fill();
    c.strokeStyle = '#9ca3af'; c.lineWidth = 4; c.beginPath(); c.moveTo(13, 10); c.lineTo(25, -8); c.stroke();
  } else if (u.cls === 'spitter') {
    c.fillStyle = cls.color; c.beginPath(); c.ellipse(0, 6, 17, 17, 0, 0, 7); c.fill();
    c.fillStyle = '#fda4af'; c.beginPath(); c.ellipse(0, 12, 9, 10, 0, 0, 7); c.fill();
    c.fillStyle = '#881337'; c.beginPath(); c.ellipse(0, -14, 6, 4, 0, 0, 7); c.fill();
    c.fillStyle = '#fb923c'; c.beginPath(); c.arc(0, -14, 2.6 + Math.sin(time * 6 + u.id) * 0.7, 0, 7); c.fill();
  } else if (u.cls === 'brute') {
    c.fillStyle = steel; c.fillRect(-10, -32, 20, 7);
    c.strokeStyle = '#450a0a'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(-9, -28); c.quadraticCurveTo(-19, -30, -18, -40); c.stroke();
    c.beginPath(); c.moveTo(9, -28); c.quadraticCurveTo(19, -30, 18, -40); c.stroke();
    c.strokeStyle = wood; c.lineWidth = 5; c.beginPath(); c.moveTo(14, 14); c.lineTo(24, -14); c.stroke();
    c.fillStyle = '#374151'; rr(c, 15, -28, 17, 16, 3); c.fill();
    c.fillStyle = '#f97316'; c.beginPath(); c.arc(23, -20, 3.5, 0, 7); c.fill();
  } else if (u.cls === 'shade') {
    c.fillStyle = '#2e1065'; c.beginPath(); c.arc(0, -20, 11, Math.PI * 0.9, Math.PI * 2.1); c.lineTo(10, -8); c.lineTo(-10, -8); c.closePath(); c.fill();
    c.fillStyle = '#c084fc'; c.beginPath(); c.arc(-3, -20, 1.9, 0, 7); c.arc(3, -20, 1.9, 0, 7); c.fill();
    c.strokeStyle = '#e9d5ff'; c.lineWidth = 3; c.beginPath(); c.moveTo(12, 8); c.lineTo(23, -4); c.stroke();
    c.fillStyle = 'rgba(168,85,247,0.35)'; c.beginPath(); c.ellipse(0, 24, 16, 5, 0, 0, 7); c.fill();
  } else if (u.cls === 'ashlord') {
    c.fillStyle = '#450a0a'; c.beginPath(); c.moveTo(-14, -12); c.lineTo(-22, 24); c.lineTo(-8, 24); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(14, -12); c.lineTo(22, 24); c.lineTo(8, 24); c.closePath(); c.fill();
    c.fillStyle = PALETTE.gold;
    c.beginPath(); c.moveTo(-9, -26); c.lineTo(-9, -38); c.lineTo(-4, -30); c.lineTo(0, -41); c.lineTo(4, -30); c.lineTo(9, -38); c.lineTo(9, -26); c.closePath(); c.fill();
    c.fillStyle = '#ef4444'; c.beginPath(); c.arc(0, -29, 2.6, 0, 7); c.fill();
    c.strokeStyle = '#1f2937'; c.lineWidth = 4; c.beginPath(); c.moveTo(15, 14); c.lineTo(22, -24); c.stroke();
    const glow = c.createRadialGradient(22, -29, 1, 22, -29, 14);
    glow.addColorStop(0, '#fff7cc'); glow.addColorStop(0.4, '#ef4444'); glow.addColorStop(1, 'rgba(220,38,38,0)');
    c.fillStyle = glow; c.beginPath(); c.arc(22, -29, 14, 0, 7); c.fill();
  }
  c.restore();
}

function drawPanel(c, s, view) {
  c.fillStyle = PALETTE.panel; rr(c, PANEL_X, 88, 392, 612, 12); c.fill();
  c.strokeStyle = PALETTE.panelEdge; c.lineWidth = 2; rr(c, PANEL_X, 88, 392, 612, 12); c.stroke();
  const u = currentUnit(s);
  const focus = (view && view.focusUnit) || u;
  text(c, '🎯 OBJECTIVE', PANEL_X + 16, 108, 12, PALETTE.gold, 'left', true);
  wrapText(c, s.objective, PANEL_X + 16, 128, 360, 14, PALETTE.text, 17, 2);
  if (focus) drawUnitCard(c, s, focus, u);
  if (view && view.forecastTarget && u && u.side === 'player') drawForecast(c, s, u, view.forecastTarget);
  else if (u) {
    const ab = CLASSES[u.cls].ability;
    wrapText(c, u.side === 'player' ? `✦ ${ab.name}: ${ab.desc}` : 'Enemy is acting… watch the forecast when you strike back.',
      PANEL_X + 16, 408, 360, 13, PALETTE.dim, 16, 2);
    const t = terrainAt(s, u.x, u.y);
    text(c, `Standing on ${t.name}${t.def ? ` (+${t.def} DEF)` : ''}${t.evade ? ` (+${t.evade} evade)` : ''}${t.high ? ' (ranged +1 range, +10 hit)' : ''}`,
      PANEL_X + 16, 444, 13, PALETTE.dim);
  }
  for (const b of getButtons(s)) {
    c.fillStyle = b.enabled ? (b.id === 'ability' ? '#7c2d12' : '#1d2f52') : '#141f36';
    rr(c, b.x, b.y, b.w, b.h, 8); c.fill();
    c.strokeStyle = b.enabled ? (b.id === 'ability' ? PALETTE.gold : '#3b5a8f') : '#24334f';
    c.lineWidth = 1.8; rr(c, b.x, b.y, b.w, b.h, 8); c.stroke();
    text(c, b.label, b.x + b.w / 2, b.y + b.h / 2, 14.5, b.enabled ? PALETTE.text : '#5b6f96', 'center', true);
  }
  text(c, 'BATTLE LOG', PANEL_X + 16, 570, 11, PALETTE.dim, 'left', true);
  s.log.slice(0, 5).forEach((entry, i) => {
    const color = entry.kind === 'good' ? PALETTE.good : entry.kind === 'bad' ? PALETTE.bad
      : entry.kind === 'gold' ? PALETTE.gold : entry.kind === 'dim' ? PALETTE.dim : PALETTE.text;
    wrapText(c, '• ' + entry.text, PANEL_X + 16, 590 + i * 21, 362, 12.5, color, 15, 1);
  });
}

function drawUnitCard(c, s, u, current) {
  const cls = CLASSES[u.cls], x = PANEL_X + 16, y = 168;
  c.fillStyle = '#0d1830'; rr(c, x, y, 360, 118, 10); c.fill();
  c.strokeStyle = u.side === 'player' ? '#2563eb' : '#dc2626'; c.lineWidth = 2; rr(c, x, y, 360, 118, 10); c.stroke();
  drawUnitFigure(c, u, x + 42, y + 58, 1.25, s.time);
  text(c, `${u.name}  Lv${u.level}`, x + 84, y + 24, 19, PALETTE.text, 'left', true);
  text(c, `${cls.label} • ${cls.weapon}${current && current.id === u.id && !s.result ? '  •  ACTING NOW' : ''}`, x + 84, y + 46, 13, PALETTE.gold);
  const pct = Math.max(0, u.hp / u.maxHp);
  c.fillStyle = '#1f2937'; rr(c, x + 84, y + 58, 250, 15, 4); c.fill();
  c.fillStyle = pct > 0.5 ? '#4ade80' : pct > 0.25 ? '#facc15' : '#ef4444';
  if (pct > 0) { rr(c, x + 84, y + 58, 250 * pct, 15, 4); c.fill(); }
  text(c, `HP ${u.hp}/${u.maxHp}`, x + 209, y + 66, 12, '#fff', 'center', true);
  text(c, `ATK ${u.atk}  DEF ${u.def}  SPD ${u.spd}  MOVE ${u.move}  RNG ${u.range[0]}${u.range[1] > u.range[0] ? '–' + u.range[1] : ''}  CRIT ${u.crit}%`,
    x + 84, y + 92, 13, PALETTE.text, 'left', true);
  text(c, `✦ ${cls.ability.name}${u.cd ? ` — ready in ${u.cd} turn${u.cd > 1 ? 's' : ''}` : ' — READY'}`, x + 84, y + 110, 12.5, u.cd ? PALETTE.dim : PALETTE.good);
}

function drawForecast(c, s, attacker, defender) {
  const x = PANEL_X + 16, y = 298, f = forecast(s, attacker, defender);
  c.fillStyle = '#2a1408'; rr(c, x, y, 360, 152, 10); c.fill();
  c.strokeStyle = '#f97316'; c.lineWidth = 2; rr(c, x, y, 360, 152, 10); c.stroke();
  text(c, '⚔ COMBAT FORECAST — click the foe to strike', x + 14, y + 18, 13.5, PALETTE.gold, 'left', true);
  drawUnitFigure(c, attacker, x + 34, y + 62, 0.85, s.time);
  drawUnitFigure(c, defender, x + 318, y + 62, 0.85, s.time);
  text(c, attacker.name, x + 34, y + 96, 12.5, PALETTE.text, 'center', true);
  text(c, defender.name, x + 318, y + 96, 12.5, PALETTE.text, 'center', true);
  text(c, `${f.dmg} DMG${f.strikes > 1 ? ' ×2' : ''}`, x + 180, y + 48, 22, '#fca5a5', 'center', true);
  text(c, `${f.hit}% hit   •   ${f.crit}% crit`, x + 180, y + 74, 14.5, PALETTE.text, 'center', true);
  if (canCounter(s, defender, attacker)) {
    const cf = forecast(s, defender, attacker);
    text(c, `Counter: ${cf.dmg} DMG, ${cf.hit}% hit`, x + 180, y + 96, 13.5, '#fdba74', 'center');
  } else text(c, 'No counterattack — out of their range', x + 180, y + 96, 13.5, PALETTE.good, 'center');
  const lethal = f.dmg * f.strikes >= defender.hp;
  text(c, lethal ? '☠ LETHAL if it lands!' : f.mods.join(' • ') || 'No terrain modifiers',
    x + 180, y + 122, 12.5, lethal ? '#fbbf24' : PALETTE.dim, 'center', lethal);
  text(c, `Foe HP ${defender.hp}/${defender.maxHp} on ${TERRAIN[s.grid[defender.y][defender.x]].name}`, x + 180, y + 140, 12, PALETTE.dim, 'center');
}

function wrapText(c, str, x, y, maxW, size, color, lineH, maxLines) {
  c.font = `${size}px Georgia, serif`; c.fillStyle = color; c.textAlign = 'left'; c.textBaseline = 'middle';
  const words = str.split(' '); let line = '', lines = 0;
  for (const w of words) {
    if (c.measureText(line + ' ' + w).width > maxW && line) {
      c.fillText(line, x, y + lines * lineH); lines++; line = w;
      if (lines >= maxLines) return;
    } else line = line ? line + ' ' + w : w;
  }
  if (line && lines < maxLines) c.fillText(line, x, y + lines * lineH);
}

function drawFloaters(c, s) {
  for (const f of s.floaters) {
    const { cx, cy } = tileCenter(f.x, f.y);
    c.globalAlpha = Math.max(0, 1 - f.t / 1.4);
    c.strokeStyle = 'rgba(0,0,0,0.8)'; c.lineWidth = 4;
    c.font = `700 ${f.big ? 26 : 19}px Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.strokeText(f.text, cx, cy - 34 - f.t * 34);
    c.fillStyle = f.color; c.fillText(f.text, cx, cy - 34 - f.t * 34);
    c.globalAlpha = 1;
  }
}
function drawBanner(c, s) {
  const a = Math.min(1, s.bannerT / 0.6, (2.2 - s.bannerT) / 0.4 + 0.2);
  c.globalAlpha = Math.max(0, Math.min(1, a));
  c.fillStyle = 'rgba(7,13,26,0.82)'; rr(c, 180, 330, 520, 84, 14); c.fill();
  c.strokeStyle = PALETTE.gold; c.lineWidth = 2; rr(c, 180, 330, 520, 84, 14); c.stroke();
  text(c, s.banner, 440, 362, 25, PALETTE.gold, 'center', true);
  text(c, s.objective, 440, 392, 14, PALETTE.text, 'center');
  c.globalAlpha = 1;
}
function drawResult(c, s) {
  const win = s.result === 'victory' || s.result === 'campaign';
  c.fillStyle = 'rgba(5,9,18,0.78)'; c.fillRect(BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16);
  const cx = BOARD_X + COLS * TILE / 2, cy = BOARD_Y + ROWS * TILE / 2;
  text(c, win ? '🏮' : '🌑', cx, cy - 108, 54, '#fff', 'center');
  text(c, s.result === 'campaign' ? 'THE LANTERNS BURN AGAIN' : win ? 'CHAPTER CLEAR!' : 'THE LANTERNS FALL',
    cx, cy - 48, 38, win ? PALETTE.gold : PALETTE.bad, 'center', true);
  text(c, s.resultText || '', cx, cy - 8, 16, PALETTE.text, 'center');
  text(c, `Rounds: ${s.round}   •   Foes felled: ${s.kills}   •   Heroes standing: ${alive(s, 'player').length}/5`,
    cx, cy + 24, 15, PALETTE.dim, 'center');
  c.fillStyle = '#7c2d12'; rr(c, cx - 150, cy + 52, 300, 50, 10); c.fill();
  c.strokeStyle = PALETTE.gold; c.lineWidth = 2; rr(c, cx - 150, cy + 52, 300, 50, 10); c.stroke();
  text(c, s.result === 'campaign' ? '↻ Play the campaign again' : win ? '▶ Next chapter' : '↻ Try this chapter again',
    cx, cy + 77, 17, '#fff', 'center', true);
}
export const RESULT_BUTTON = { x: BOARD_X + COLS * TILE / 2 - 150, y: BOARD_Y + ROWS * TILE / 2 + 52, w: 300, h: 50 };
