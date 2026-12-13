// Synthesized sound: every effect and the quiet arpeggio loop are made
// with WebAudio oscillators. No audio files, no network.

let ctx = null;
let master = null;
let muted = false;
let musicTimer = null;
let musicStep = 0;

function ensureContext() {
  if (ctx) {
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return ctx;
}

function tone(freq, dur, type, vol, slideTo, delay) {
  if (muted || !ensureContext()) return;
  const t0 = ctx.currentTime + (delay || 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || "sine";
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(vol || 0.16, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, vol, delay) {
  if (muted || !ensureContext()) return;
  const t0 = ctx.currentTime + (delay || 0);
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 1400;
  const gain = ctx.createGain();
  gain.gain.value = vol || 0.14;
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, "triangle", 0.1); },
  move() { tone(300, 0.09, "sine", 0.07, 420); },
  hit() { noise(0.12, 0.18); tone(150, 0.14, "square", 0.08, 80); },
  crit() { noise(0.18, 0.22); tone(880, 0.22, "sawtooth", 0.1, 1320); },
  miss() { noise(0.14, 0.06); tone(500, 0.14, "sine", 0.05, 300); },
  heal() { tone(523, 0.18, "sine", 0.1); tone(784, 0.24, "sine", 0.1, null, 0.1); },
  ability() { tone(392, 0.16, "triangle", 0.12); tone(587, 0.2, "triangle", 0.12, null, 0.09); },
  fall() { tone(220, 0.4, "triangle", 0.14, 70); },
  turn() { tone(740, 0.08, "triangle", 0.07); },
  victory() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, "triangle", 0.13, null, i * 0.14)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.34, "triangle", 0.12, null, i * 0.17)); },
};

// A slow lantern-lit arpeggio in D minor, kept well under the effects.
const SCALE = [293.66, 349.23, 440, 523.25, 587.33, 523.25, 440, 349.23];
export function startMusic() {
  if (musicTimer || !ensureContext()) return;
  musicTimer = setInterval(() => {
    if (muted) return;
    const freq = SCALE[musicStep % SCALE.length];
    tone(freq, 0.9, "sine", 0.035);
    if (musicStep % 8 === 0) tone(146.83, 1.8, "sine", 0.04);
    musicStep += 1;
  }, 460);
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() {
  return muted;
}

export function unlockAudio() {
  ensureContext();
  startMusic();
}
