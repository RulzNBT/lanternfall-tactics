// audio.js — synthesized sound effects and a quiet lute-ish arpeggio. One job: sound, no files.
let ctx = null, muted = false, musicTimer = null;
export function isMuted() { return muted; }
export function toggleMute() { muted = !muted; return muted; }
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type = 'sine', vol = 0.12, slide = 0, delay = 0) {
  if (muted) return; const c = ac(); if (!c) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
}
export function sfx(name) {
  if (name === 'move') tone(320, 0.09, 'triangle', 0.05, 120);
  else if (name === 'select') tone(660, 0.07, 'triangle', 0.06);
  else if (name === 'hit') { tone(160, 0.16, 'square', 0.10, -90); tone(90, 0.2, 'sine', 0.14, -40); }
  else if (name === 'crit') { tone(880, 0.22, 'sawtooth', 0.10, -500); tone(140, 0.25, 'square', 0.12, -80); }
  else if (name === 'miss') tone(520, 0.16, 'sine', 0.06, -260);
  else if (name === 'heal') [523, 659, 784].forEach((f, i) => tone(f, 0.22, 'sine', 0.07, 0, i * 0.09));
  else if (name === 'ability') { tone(220, 0.3, 'sawtooth', 0.07, 440); tone(440, 0.3, 'triangle', 0.08, 220, 0.05); }
  else if (name === 'fall') tone(300, 0.45, 'triangle', 0.10, -220);
  else if (name === 'turn') tone(494, 0.12, 'triangle', 0.06);
  else if (name === 'victory') [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', 0.10, 0, i * 0.14));
  else if (name === 'defeat') [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.10, 0, i * 0.18));
}
const SCALE = [262, 294, 330, 392, 440, 523, 587, 659];
let step = 0;
export function startMusic() {
  if (musicTimer) return;
  musicTimer = setInterval(() => {
    if (muted || !ctx) return;
    const notes = [0, 2, 4, 2, 5, 4, 2, 1, 0, 2, 4, 7, 5, 4, 2, 1];
    tone(SCALE[notes[step % notes.length]], 0.5, 'triangle', 0.028);
    if (step % 4 === 0) tone(131, 1.1, 'sine', 0.035);
    step++;
  }, 420);
}
