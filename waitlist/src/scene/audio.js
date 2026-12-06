// Crabb sound: a chiptune × trap soundtrack and arcade effects, all synthesized
// with Web Audio (no files). Dry and punchy: pulse-wave leads, 808 kicks,
// tight claps and hats. Browsers only allow sound after a tap: call initAudio()
// from a click or key press.

let ctx = null;
let master, comp, musicBus, sfxBus, echoIn, duckGain, pulse25, pulse12;
export let muted = false;
let vol = 1;

const VOL = 1.25;
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
// A natural minor. Root A (MIDI 57 = A3).
const KEY = 57;
const SCALE = [0, 2, 3, 5, 7, 8, 10];
const n = (d, oct = 0) => KEY + 12 * (oct + Math.floor(d / 7)) + SCALE[((d % 7) + 7) % 7];

export function initAudio() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }

  comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.knee.value = 6; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.12;
  master = ctx.createGain(); master.gain.value = muted ? 0 : VOL * vol;
  comp.connect(master).connect(ctx.destination);

  // A clean echo for leads (instead of a noisy reverb).
  echoIn = ctx.createGain(); echoIn.gain.value = 1;
  const delay = ctx.createDelay(1); delay.delayTime.value = 0.18;
  const fb = ctx.createGain(); fb.gain.value = 0.32;
  const tone = ctx.createBiquadFilter(); tone.type = "lowpass"; tone.frequency.value = 3200;
  const wet = ctx.createGain(); wet.gain.value = 0.35;
  echoIn.connect(delay); delay.connect(tone).connect(fb).connect(delay); tone.connect(wet).connect(comp);

  duckGain = ctx.createGain(); duckGain.gain.value = 1;
  musicBus = ctx.createGain(); musicBus.gain.value = 0.7;
  musicBus.connect(duckGain).connect(comp);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.95;
  sfxBus.connect(comp);

  // Pulse waves: the classic console square-lead colours.
  pulse25 = makePulse(0.25);
  pulse12 = makePulse(0.125);
  scheduler();
}

function makePulse(duty) {
  const N = 64, re = new Float32Array(N), im = new Float32Array(N);
  for (let k = 1; k < N; k++) im[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
  return ctx.createPeriodicWave(re, im);
}

export function setMuted(v) {
  muted = v;
  if (master) master.gain.setTargetAtTime(v ? 0 : VOL * vol, ctx.currentTime, 0.04);
}
export function setVolume(v) {
  vol = Math.max(0, Math.min(1, v));
  if (master) master.gain.setTargetAtTime(muted ? 0 : VOL * vol, ctx.currentTime, 0.04);
}

const now = () => ctx.currentTime;

function duck(amount = 0.4, time = 0.4) {
  if (!ctx) return;
  const t = now();
  duckGain.gain.cancelScheduledValues(t);
  duckGain.gain.setTargetAtTime(amount, t, 0.015);
  duckGain.gain.setTargetAtTime(1, t + time, 0.18);
}

// ───────────────────────── voices ─────────────────────────
function voice({ t, wave = "square", f, f2, glide = 0.08, a = 0.003, d = 0.15, peak = 0.2, out = musicBus, echo = 0, lp, vib = 0 }) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  if (wave === "p25") o.setPeriodicWave(pulse25);
  else if (wave === "p12") o.setPeriodicWave(pulse12);
  else o.type = wave;
  o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + glide);
  if (vib) {
    const l = ctx.createOscillator(), lg = ctx.createGain();
    l.frequency.value = 7; lg.gain.value = f * vib;
    l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + a + d + 0.05);
  }
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  let node = o;
  if (lp) { const fl = ctx.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = lp; node.connect(fl); node = fl; }
  node.connect(g).connect(out);
  if (echo) { const e = ctx.createGain(); e.gain.value = echo; g.connect(e).connect(echoIn); }
  o.start(t); o.stop(t + a + d + 0.05);
}

let nbuf = null;
function burst({ t, d = 0.05, peak = 0.3, type = "highpass", f = 6000, q = 0.8, out = musicBus }) {
  if (!nbuf) {
    nbuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const x = nbuf.getChannelData(0);
    for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1;
  }
  const s = ctx.createBufferSource(); s.buffer = nbuf;
  const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(peak, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(fl).connect(g).connect(out);
  s.start(t, Math.random() * 0.5); s.stop(t + d + 0.02);
}

// Drums: short and dry.
const kick808 = (t, v = 1, long = false, out = musicBus) => {
  voice({ t, wave: "sine", f: 180, f2: 45, glide: 0.09, d: long ? 0.9 : 0.32, peak: 0.95 * v, out });
  voice({ t, wave: "triangle", f: 900, f2: 120, glide: 0.02, d: 0.025, peak: 0.25 * v, out });
};
const clap = (t, v = 1, out = musicBus) => {
  [0, 0.009, 0.018].forEach((o) => burst({ t: t + o, d: 0.012, peak: 0.35 * v, type: "bandpass", f: 1600, q: 1.2, out }));
  burst({ t: t + 0.022, d: 0.11, peak: 0.28 * v, type: "bandpass", f: 1400, q: 1, out });
};
const hat = (t, v = 1) => burst({ t, d: 0.028, peak: 0.16 * v, type: "highpass", f: 9000 });
const openHat = (t, v = 1) => burst({ t, d: 0.12, peak: 0.1 * v, type: "highpass", f: 8000 });
const bassNote = (t, m, len, v = 1) => {
  voice({ t, wave: "p25", f: hz(m), d: len, peak: 0.16 * v, lp: 1400 });
  voice({ t, wave: "sine", f: hz(m - 12), d: len, peak: 0.3 * v });
};
const lead = (t, m, len, v = 1) => voice({ t, wave: "p25", f: hz(m), d: len, a: 0.004, peak: 0.12 * v, echo: 0.6, vib: 0.006 });
const arp = (t, m, v = 1) => voice({ t, wave: "p12", f: hz(m), d: 0.09, peak: 0.07 * v, echo: 0.25 });
const chord = (t, ms, len, v = 1, out = musicBus) => ms.forEach((m) => voice({ t, wave: "sawtooth", f: hz(m), d: len, a: 0.03, peak: 0.035 * v, lp: 1800, out }));

// ───────────────────────── music ─────────────────────────
let scene = null, step = 0, nextTime = 0, intensity = 0;
export function setMusic(name) {
  if (!ctx || scene === name) return;
  scene = name; step = 0; nextTime = now() + 0.06;
}
export function setIntensity(v) { intensity = Math.max(0, Math.min(1, v)); }

// i – VI – III – VII in A minor: Am F C G.
const PROG = [[0, 2, 4], [5, 7, 9], [2, 4, 6], [6, 8, 10]];
// The hook: 2 bars of 16ths (null = rest), scale degrees.
const HOOK = [4, null, 4, 7, null, 6, 4, null, 2, null, 4, null, 0, null, null, null,
              4, null, 4, 7, null, 9, 7, null, 6, null, 4, 2, 4, null, null, null];
const MENU_HOOK = [7, null, null, 4, null, null, 6, null, 4, null, 2, null, 4, null, null, null];
const BASS = [0, null, 0, null, 0, 0, null, 0, 0, null, 0, null, 0, 0, 12, null];

// Schedule notes slightly ahead of time. Runs on a timer and on every animation
// frame, and skips (rather than piles up) any beats missed during a hitch.
export function tickAudio() {
  if (!ctx || !scene) return;
  if (nextTime < now() - 0.05) {
    const stepLen = 60 / (scene === "play" ? 128 + intensity * 12 : 100) / 4;
    const missed = Math.ceil((now() - nextTime) / stepLen);
    step += missed;
    nextTime += missed * stepLen;
  }
  while (nextTime < now() + 0.3) {
    play(step, nextTime);
    const bpm = scene === "play" ? 128 + intensity * 12 : 100;
    nextTime += 60 / bpm / 4;
    step++;
  }
}
function scheduler() {
  setInterval(tickAudio, 25);
}

function play(s, t) {
  const bar = Math.floor(s / 16), i = s % 16, c = PROG[bar % 4];
  const len16 = 60 / 128 / 4;

  if (scene === "intro") {
    // Dark pulse: a low synth swell every two bars, quiet thin arps on top.
    if (i === 0 && bar % 2 === 0) chord(t, [n(0, -1), n(4, -1), n(7, -1)], 2.2, 0.9);
    if (i === 0) voice({ t, wave: "sine", f: hz(n(0, -2)), d: 1.1, a: 0.2, peak: 0.25 });
    if (i % 4 === 2) arp(t, n([0, 2, 4, 6][(i / 4) | 0], 1), 0.6);
    return;
  }

  if (scene === "menu") {
    if (i === 0 || i === 10) kick808(t, 0.7);
    if (i === 4 || i === 12) clap(t, 0.55);
    if (i % 2 === 1) hat(t, 0.6);
    if (i === 0) chord(t, c.map((d) => n(d, 0)), 1.2, 0.8);
    if (i % 4 === 0 || i === 6) bassNote(t, n(c[0], -1), 0.18, 0.8);
    if (i % 2 === 0) arp(t, n(c[(i / 2) % 3], 1 + (i >= 8 ? 1 : 0)), 0.7);
    const h = MENU_HOOK[i];
    if (bar % 2 === 1 && h !== null) lead(t, n(h, 1), 0.22, 0.8);
    return;
  }

  if (scene === "play") {
    const lift = intensity;
    if (i % 4 === 0) kick808(t, 1);
    if (i === 4 || i === 12) clap(t);
    if (i % 2 === 1) hat(t, 0.9);
    if (lift > 0.35 && i % 2 === 0 && i % 4 !== 0) hat(t, 0.55);
    if (lift > 0.7 && (i === 7 || i === 15)) { hat(t + len16 / 3, 0.5); hat(t + (2 * len16) / 3, 0.5); } // trap rolls
    if (i === 14) openHat(t, 0.9);
    const b = BASS[i];
    if (b !== null) bassNote(t, n(c[0], -1) + b, len16 * 1.4, 1);
    if (i === 0) chord(t, c.map((d) => n(d, 0)), len16 * 14, 0.9);
    if (i % 2 === 0) arp(t, n(c[(i / 2) % 3], 1 + (i % 4 === 2 ? 1 : 0)), 0.9);
    const h = HOOK[(bar % 2) * 16 + i];
    if (bar % 4 >= 2 && h !== null) lead(t, n(h, 1) + (lift > 0.6 ? 12 : 0), len16 * 1.6, 1);
    return;
  }

  if (scene === "results") {
    if (s === 0) { chord(t, [n(0, 0), n(2, 0), n(4, 0), n(7, 0)], 1.8, 1.2); kick808(t, 0.9, true); }
    if (s === 24) scene = null;
  }
}

// ───────────────────────── effects ─────────────────────────
const fx = (fn) => (...args) => { if (ctx && !muted) fn(now(), ...args); };
let combo = 0, comboUntil = 0;

export const sfx = {
  // Intro
  heartbeat: fx((t) => { kick808(t, 0.6, false, sfxBus); kick808(t + 0.2, 0.42, false, sfxBus); }),
  ember: fx((t) => [0, 4, 7].forEach((d, k) => voice({ t: t + k * 0.06, wave: "p12", f: hz(n(d, 2)), d: 0.25, peak: 0.07, out: sfxBus, echo: 0.6 }))),
  fall: fx((t) => voice({ t, wave: "p25", f: 1800, f2: 200, glide: 1.15, d: 1.2, a: 0.02, peak: 0.08, out: sfxBus, echo: 0.3 })),
  land: fx((t) => {
    duck(0.15, 0.9);
    kick808(t, 1.2, true, sfxBus);
    voice({ t, wave: "square", f: 220, f2: 40, glide: 0.35, d: 0.4, peak: 0.12, out: sfxBus, lp: 1200 });
    burst({ t, d: 0.09, peak: 0.4, type: "lowpass", f: 2400, out: sfxBus });
  }),
  riser: fx((t) => {
    // An 8-bit riser: an arpeggio climbing faster and higher into the title.
    for (let k = 0; k < 24; k++) {
      const p = k / 24;
      voice({ t: t + 2.1 * (1 - Math.pow(1 - p, 1.6)), wave: "p25", f: hz(n([0, 2, 4][k % 3], Math.floor(k / 6))), d: 0.07, peak: 0.04 + p * 0.07, out: sfxBus, echo: 0.2 });
    }
    voice({ t, wave: "sawtooth", f: hz(n(0, -1)), f2: hz(n(0, 1)), glide: 2.2, a: 1.8, d: 0.4, peak: 0.06, out: sfxBus, lp: 2500 });
  }),
  title: fx((t) => {
    duck(0.2, 1.2);
    kick808(t, 1.3, true, sfxBus);
    clap(t, 1, sfxBus);
    chord(t, [n(0, 0), n(4, 0), n(7, 0), n(11, 0)], 1.6, 1.7, sfxBus);
    [7, 9, 11, 14].forEach((d, k) => voice({ t: t + 0.12 + k * 0.1, wave: "p25", f: hz(n(d, 1)), d: 0.3, peak: 0.1, out: sfxBus, echo: 0.6 }));
  }),
  snap: fx((t) => { voice({ t, wave: "square", f: 2400, f2: 1200, glide: 0.02, d: 0.03, peak: 0.12, out: sfxBus }); voice({ t: t + 0.06, wave: "square", f: 2600, f2: 1300, glide: 0.02, d: 0.03, peak: 0.1, out: sfxBus }); }),
  // UI
  click: fx((t) => voice({ t, wave: "p25", f: hz(n(4, 2)), d: 0.05, peak: 0.12, out: sfxBus })),
  swish: fx((t) => voice({ t, wave: "p12", f: hz(n(0, 1)), f2: hz(n(0, 3)), glide: 0.12, d: 0.14, peak: 0.08, out: sfxBus, echo: 0.3 })),
  start: fx((t) => [0, 2, 4, 7].forEach((d, k) => voice({ t: t + k * 0.06, wave: "p25", f: hz(n(d, 2)), d: 0.12, peak: 0.12, out: sfxBus, echo: 0.3 }))),
  // Gameplay
  hop: fx((t) => voice({ t, wave: "p25", f: 380, f2: 760, glide: 0.06, d: 0.07, peak: 0.1, out: sfxBus })),
  eat: fx((t) => {
    combo = t < comboUntil ? Math.min(combo + 1, 8) : 0; comboUntil = t + 2;
    voice({ t, wave: "square", f: hz(n(4 + combo, 2)), d: 0.06, peak: 0.12, out: sfxBus });
    voice({ t: t + 0.06, wave: "square", f: hz(n(7 + combo, 2)), d: 0.16, peak: 0.12, out: sfxBus, echo: 0.2 });
  }),
  golden: fx((t) => [0, 2, 4, 7, 9, 11, 14].forEach((d, k) => voice({ t: t + 0.12 + k * 0.035, wave: "p12", f: hz(n(d, 2)), d: 0.12, peak: 0.1, out: sfxBus, echo: 0.4 }))),
  net: fx((t) => { duck(0.5, 0.5); voice({ t, wave: "sawtooth", f: 900, f2: 90, glide: 0.45, d: 0.5, peak: 0.13, out: sfxBus, lp: 2600, vib: 0.08 }); }),
  crack: fx((t) => [0, 0.07, 0.15].forEach((o) => voice({ t: t + o, wave: "square", f: 1500 + Math.random() * 600, f2: 700, glide: 0.02, d: 0.025, peak: 0.07, out: sfxBus }))),
  crumble: fx((t) => { voice({ t, wave: "p25", f: 200, f2: 40, glide: 0.5, d: 0.55, peak: 0.16, out: sfxBus, lp: 900 }); burst({ t, d: 0.15, peak: 0.2, type: "lowpass", f: 900, out: sfxBus }); }),
  screech: fx((t) => {
    duck(0.55, 0.8);
    voice({ t, wave: "p25", f: 2200, f2: 1300, glide: 0.3, d: 0.32, peak: 0.08, out: sfxBus, vib: 0.05, echo: 0.3 });
    voice({ t: t + 0.36, wave: "p25", f: 2400, f2: 1400, glide: 0.3, d: 0.32, peak: 0.07, out: sfxBus, vib: 0.05, echo: 0.3 });
  }),
  dive: fx((t) => voice({ t, wave: "p25", f: 500, f2: 2200, glide: 0.3, d: 0.32, peak: 0.08, out: sfxBus })),
  strike: fx((t) => { kick808(t, 0.9, false, sfxBus); burst({ t, d: 0.08, peak: 0.35, type: "lowpass", f: 3000, out: sfxBus }); }),
  tide: fx((t) => {
    duck(0.55, 1);
    for (let k = 0; k < 4; k++) voice({ t: t + k * 0.22, wave: "p25", f: k % 2 ? 660 : 880, d: 0.18, peak: 0.09, out: sfxBus });
  }),
  slide: fx((t) => { voice({ t, wave: "p12", f: hz(n(0, 3)), f2: hz(n(4, 3)), glide: 0.15, d: 0.16, peak: 0.06, out: sfxBus, echo: 0.4 }); burst({ t, d: 0.12, peak: 0.08, type: "highpass", f: 7000, out: sfxBus }); }),
  vent: fx((t) => voice({ t, wave: "p25", f: 70, f2: 140, glide: 0.9, a: 0.1, d: 1.0, peak: 0.14, out: sfxBus, lp: 600, vib: 0.06 })),
  erupt: fx((t) => {
    kick808(t, 0.8, true, sfxBus);
    burst({ t, d: 0.5, peak: 0.28, type: "bandpass", f: 900, q: 0.6, out: sfxBus });
    voice({ t, wave: "sawtooth", f: 160, f2: 600, glide: 0.25, d: 0.4, peak: 0.08, out: sfxBus, lp: 1800 });
  }),
  goal: fx((t) => {
    duck(0.35, 1.2);
    [0, 4, 7, 12, 16].forEach((d, k) => voice({ t: t + k * 0.07, wave: "p25", f: hz(n(d, 2)), d: 0.22, peak: 0.12, out: sfxBus, echo: 0.5 }));
    chord(t + 0.35, [n(0, 1), n(4, 1), n(7, 1)], 0.9, 1, sfxBus);
  }),
  locked: fx((t) => { voice({ t, wave: "square", f: 180, d: 0.09, peak: 0.1, out: sfxBus, lp: 1500 }); voice({ t: t + 0.11, wave: "square", f: 140, d: 0.14, peak: 0.1, out: sfxBus, lp: 1500 }); }),
  hurt: fx((t) => {
    duck(0.25, 0.7);
    kick808(t, 1, false, sfxBus);
    voice({ t, wave: "square", f: 520, f2: 90, glide: 0.4, d: 0.45, peak: 0.12, out: sfxBus, lp: 2000 });
  }),
  tick: fx((t, last = false) => voice({ t, wave: "p25", f: last ? 1760 : 1320, d: 0.07, peak: 0.12, out: sfxBus })),
  over: fx((t) => {
    duck(0.15, 2);
    [7, 6, 4, 2, 0].forEach((d, k) => voice({ t: t + k * 0.14, wave: "p25", f: hz(n(d, 2)), d: 0.16, peak: 0.12, out: sfxBus, echo: 0.3 }));
    kick808(t + 0.72, 1, true, sfxBus);
  }),
};
