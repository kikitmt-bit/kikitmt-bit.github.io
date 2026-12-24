// Tous les sons sont fabriqués dans le navigateur (aucun fichier) : une petite boîte à instruments, un écho de pièce,
// les bruitages du jeu, et un groove de salon des années 70 pour la télé.
let ctx = null, out = null, wet = null, noiseBuf = null, muted = false, musicOn = true;
try { muted = localStorage.getItem("md_muted") === "1"; musicOn = localStorage.getItem("md_music") !== "0"; } catch {}
const VOL = 0.55;
export const isMuted = () => muted;
export const isMusic = () => musicOn;
export const isReady = () => !!ctx && ctx.state === "running";
export function setMuted(m) { muted = m; try { localStorage.setItem("md_muted", m ? "1" : "0"); } catch {} if (out) out.gain.value = m ? 0 : VOL; }

export function build(c) { // c : le vrai contexte audio, ou un contexte de test
  ctx = c;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(ctx.destination);
  out = ctx.createGain(); out.gain.value = muted ? 0 : VOL; out.connect(comp);
  const n = ctx.sampleRate, ir = ctx.createBuffer(2, n * 1.1, n);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2); }
  const conv = ctx.createConvolver(); conv.buffer = ir; wet = ctx.createGain(); wet.gain.value = 0.35; wet.connect(conv); conv.connect(out);
  noiseBuf = ctx.createBuffer(1, n * 2, n); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
export function unlock() {
  if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; build(new AC()); }
  if (ctx.state === "suspended") ctx.resume();
}

// ---------- instruments ---------- (at : dans combien de secondes, d : durée, v : volume)
function voice(at, d, v, attack = 0.005, echo = 0.4, dest = null) {
  const t = ctx.currentTime + at, g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  g.connect(dest || out);
  if (echo) { const s = ctx.createGain(); s.gain.value = echo; g.connect(s); s.connect(wet); }
  return { t, g, end: t + d + 0.05 };
}
function osc(o, f, f2, at, d, v, opt = {}) {
  const { t, g, end } = voice(at, d, v, opt.attack, opt.echo, opt.dest), x = ctx.createOscillator();
  x.type = o; x.frequency.setValueAtTime(f, t); if (f2 !== f) x.frequency.exponentialRampToValueAtTime(f2, t + d * (opt.glide || 1));
  let last = x;
  if (opt.lp) { const q = ctx.createBiquadFilter(); q.type = "lowpass"; q.frequency.setValueAtTime(opt.lp, t); if (opt.lp2) q.frequency.exponentialRampToValueAtTime(opt.lp2, t + d); q.Q.value = opt.q || 1; x.connect(q); last = q; }
  last.connect(g); x.start(t); x.stop(end);
}
function noise(at, d, v, type, f, f2 = f, q = 1, opt = {}) {
  const { t, g, end } = voice(at, d, v, opt.attack, opt.echo ?? 0.2, opt.dest), s = ctx.createBufferSource(), b = ctx.createBiquadFilter();
  s.buffer = noiseBuf; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + d);
  s.connect(b); b.connect(g); s.start(t, Math.random()); s.stop(end);
}
const N = (m) => 440 * Math.pow(2, (m - 69) / 12); // note MIDI → fréquence
const marimba = (m, at, v = 0.3, dest) => { osc("sine", N(m), N(m), at, 0.42, v, { dest }); osc("sine", N(m) * 4, N(m) * 4, at, 0.09, v * 0.35, { dest }); };
const vibes = (m, at, v = 0.1, dest) => { osc("sine", N(m), N(m), at, 1.6, v, { echo: 0.8, dest }); osc("sine", N(m) * 3.99, N(m) * 3.99, at, 0.5, v * 0.25, { dest }); };
const brass = (m, at, d = 0.2, v = 0.13, m2 = m) => { for (const k of [1, 1.005]) osc("sawtooth", N(m) * k, N(m2) * k, at, d, v, { attack: 0.02, lp: 2600, lp2: 700, q: 2 }); };
const thud = (at, v = 0.6) => osc("sine", 150, 42, at, 0.22, v, { echo: 0.3 });
const snare = (at, v = 0.2) => { noise(at, 0.09, v, "highpass", 1800); osc("triangle", 210, 150, at, 0.06, v * 0.7); };

const clap = (at, v = 0.4, dest) => { for (const d of [0, 0.012, 0.026]) noise(at + d, 0.09, v, "bandpass", 1500, 1100, 1.4, { echo: 0.35, dest }); };
const pop = (at, f = 500, v = 0.35) => osc("sine", f, f * 2.2, at, 0.07, v, { echo: 0.2 });

// ---------- bruitages ----------
let up = 0;
const wave = (at, a, b, d, v = 0.16) => { osc("sine", N(a), N(b), at, d, v, { attack: 0.08, echo: 0.9 }); osc("triangle", N(a) * 1.006, N(b) * 1.006, at, d, v * 0.35, { attack: 0.1, echo: 0.9 }); }; // une onde, façon thérémine
const S = {
  tap: () => { osc("triangle", 520, 760, 0, 0.08, 0.5, { echo: 0 }); },
  join: () => { vibes(67, 0, 0.3); vibes(74, 0.1, 0.3); },
  send: () => { wave(0, 60, 79, 0.34, 0.3); vibes(84, 0.24, 0.2); },
  spin: () => { marimba(60 + (up % 5) * 3, 0, 0.3); },
  who: () => { [60, 63, 67, 70, 74].forEach((m, i) => vibes(m, i * 0.035, 0.24)); wave(0, 48, 60, 0.9, 0.24); thud(0, 0.5); },
  mine: () => { [67, 70, 74, 79].forEach((m, i) => marimba(m, i * 0.09, 0.4)); vibes(82, 0.36, 0.25); },
  question: () => { noise(0, 0.2, 0.7, "bandpass", 500, 3000, 0.8); [62, 69].forEach((m, i) => vibes(m, 0.1 + i * 0.09, 0.26)); },
  last: () => { [55, 58, 62, 65, 69].forEach((m, i) => brass(m, 0.06 * i, 0.6, 0.08)); wave(0, 50, 74, 1.1, 0.26); thud(0, 0.6); },
  show: () => { const m = 55 + Math.min(up, 14) * 1.5; marimba(m, 0, 0.45); vibes(m + 12, 0.02, 0.14); pop(0, 380, 0.2); },
  drum: () => { for (let i = 0; i < 18; i++) snare(i * 0.05, 0.05 + i * 0.01); wave(0, 45, 57, 0.95, 0.2); },
  target: () => { [60, 64, 67, 71, 74].forEach((m, i) => vibes(m, i * 0.03, 0.3)); thud(0, 0.7); wave(0.02, 84, 72, 0.8, 0.14); clap(0, 0.4); },
  points: () => { [72, 76, 79, 83].forEach((m, i) => marimba(m, i * 0.06, 0.3)); },
  tick: () => { osc("square", 1100, 900, 0, 0.06, 0.45, { echo: 0.2 }); },
  tock: () => { osc("square", 760, 620, 0, 0.06, 0.45, { echo: 0.2 }); },
  timeup: () => { wave(0, 72, 52, 0.7, 0.4); },
  win: () => { [[60, 0], [63, 0.13], [67, 0.26], [70, 0.39], [74, 0.6], [79, 0.76]].forEach(([m, t], i) => { const d = i === 5 ? 1.2 : 0.2; brass(m, t, d, 0.1); brass(m + 7, t, d, 0.05); vibes(m + 12, t, 0.2); }); [0.13, 0.39, 0.76, 0.95, 1.14].forEach((t) => clap(t, 0.4)); [0, 0.26, 0.76].forEach((t) => thud(t, 0.5)); },
};
export function play(n, info) {
  if (info != null) up = info;
  if (ctx && !muted && S[n]) try { S[n](); } catch (e) { console.warn("son", e); }
}
export function buzz(p) { try { navigator.vibrate && navigator.userActivation?.hasBeenActive && navigator.vibrate(p); } catch {} }
export const SOUNDS = Object.keys(S);

// ---------- la musique ---------- un petit groove de salon des années 70 : basse, piano électrique, vibraphone, maracas
const ROOT = [38, 43, 36, 41, 46, 40, 45, 45], CH = [[60, 65, 69, 72], [59, 65, 69, 74], [59, 64, 67, 74], [60, 64, 69, 72], [57, 62, 65, 69], [58, 62, 67, 70], [55, 61, 64, 70], [57, 61, 64, 67]];
const AIR = { 0: [[81, 0], [77, 1.5], [74, 2.5]], 1: [[77, 0.5], [74, 1.5]], 2: [[79, 0], [76, 1.5], [72, 2.5]], 3: [[76, 0.5], [72, 2]], 4: [[74, 0], [77, 1], [81, 2]], 5: [[82, 0], [79, 1.5]], 6: [[79, 0], [76, 1], [73, 2]], 7: [[76, 0.5]] };
const BEAT = 60 / 96;
const rhodes = (m, at, d, v, dest) => { osc("sine", N(m), N(m), at, d, v, { attack: 0.008, echo: 0.4, dest }); osc("sine", N(m) * 2, N(m) * 2, at, d * 0.4, v * 0.3, { echo: 0.3, dest }); };
let bus = null, timer = null, bar = 0, nextBar = 0;
export function scoreBar(i, at, dest) {
  const b = BEAT, k = i % 8;
  for (const [x, m, d] of [[0, 0, 0.5], [1.5, 0, 0.2], [2, 7, 0.4], [3.5, 12, 0.18]]) osc("triangle", N(ROOT[k] + m), N(ROOT[k] + m), at + x * b, d, 0.42, { lp: 520, lp2: 160, echo: 0.05, dest });
  for (const [x, d] of [[0.5, 0.3], [1.5, 0.9], [3, 0.35]]) CH[k].forEach((m) => rhodes(m, at + x * b, d, 0.055, dest));
  for (let x = 0; x < 8; x++) noise(at + x * b * 0.5, 0.045, x % 2 ? 0.09 : 0.045, "highpass", 6500, 8000, 1, { echo: 0.1, dest });
  [1, 3].forEach((x) => noise(at + x * b, 0.05, 0.16, "bandpass", 2100, 1600, 3, { echo: 0.5, dest }));
  if (i % 16 > 7) (AIR[k] || []).forEach(([m, x]) => vibes(m, at + x * b, 0.07, dest));
}
export function music(want) {
  const go = want && musicOn && isReady() && !muted && !document.hidden;
  if (go && !timer) {
    bus = ctx.createGain(); bus.gain.setValueAtTime(0.0001, ctx.currentTime); bus.gain.linearRampToValueAtTime(0.42, ctx.currentTime + 2); bus.connect(out);
    nextBar = ctx.currentTime + 0.1;
    timer = setInterval(() => { while (nextBar < ctx.currentTime + 1.2) { scoreBar(bar++, Math.max(0, nextBar - ctx.currentTime), bus); nextBar += BEAT * 4; } }, 300);
  } else if (!go && timer) {
    clearInterval(timer); timer = null;
    const old = bus; old.gain.cancelScheduledValues(ctx.currentTime); old.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.25); setTimeout(() => old.disconnect(), 2500);
  }
}
export function setMusic(m) { musicOn = m; try { localStorage.setItem("md_music", m ? "1" : "0"); } catch {} }
