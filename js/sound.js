// Sounds are synthesized with WebAudio — except Sadie's real meows (audio/sadie-meows.mp3).
// Game Boy-ish chiptune (pulse waves + triangle bass + noise drums), crunchy noms,
// and a cucumber EEK.

let ctx = null, master = null, musicBus = null, sfxBus = null, noiseBuf = null;
let muted = localStorage.getItem("sadie.sound") === "off";
const pulses = {};

function ac() {
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination);
      musicBus = ctx.createGain(); musicBus.gain.value = 0.16; musicBus.connect(master);
      sfxBus = ctx.createGain(); sfxBus.gain.value = 0.55; sfxBus.connect(master);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      queueMicrotask(loadMeows); // fetch Sadie's real meows in the background
    }
    if (ctx.state === "suspended") ctx.resume()?.catch?.(() => {});
    return ctx;
  } catch { return null; }
}

export const isMuted = () => muted;
export function setMuted(m) {
  muted = m;
  localStorage.setItem("sadie.sound", m ? "off" : "on");
  if (master) master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.02);
}

// Pulse wave with a given duty cycle (12.5% / 25% / 50% like the Game Boy's square channels)
function pulseWave(duty) {
  if (pulses[duty]) return pulses[duty];
  const n = 40, real = new Float32Array(n), imag = new Float32Array(n);
  for (let k = 1; k < n; k++) real[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
  return (pulses[duty] = ctx.createPeriodicWave(real, imag));
}
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

function note(midi, t, dur, { duty = 0.25, vol = 0.5, type = null, dest = musicBus, slide = null } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  if (type) o.type = type; else o.setPeriodicWave(pulseWave(duty));
  o.frequency.setValueAtTime(hz(midi), t);
  if (slide != null) o.frequency.exponentialRampToValueAtTime(hz(slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.005);
  g.gain.setValueAtTime(vol, t + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(dest);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(t, dur, { vol = 0.4, type = "highpass", freq = 6000, q = 0.7, dest = musicBus } = {}) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  src.playbackRate.value = 0.5 + Math.random();
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(dest);
  src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
}

/**
 * The opening of the classic funeral march (public domain), chiptune style, for the grave scene.
 * About 3.5 s long. Returns { stop() } which fades it out early.
 */
export function funeralMarch() {
  if (!ac()) return { stop() {} };
  const bus = ctx.createGain(); bus.connect(musicBus);
  const t0 = ctx.currentTime + 0.05, beat = 0.5;
  // B-flat minor: "dun, dun-da-dun, dun-da-dun-da-dun-da-dun"
  const lead = [[70, 1], [70, 0.75], [70, 0.25], [70, 1], [73, 0.75], [72, 0.25], [72, 0.75], [70, 0.25], [70, 0.75], [69, 0.25], [70, 1.5]];
  let t = t0;
  lead.forEach(([m, b]) => { note(m, t, b * beat * 0.92, { duty: 0.25, vol: 0.32, dest: bus }); t += b * beat; });
  const bass = [46, 41, 46, 41, 46, 41, 46];
  bass.forEach((m, i) => note(m, t0 + i * beat, (i === 6 ? 1.5 : 0.8) * beat, { duty: 0.5, vol: 0.34, dest: bus }));
  const chords = [[58, 61, 65], null, [58, 61, 65], null, [58, 61, 65], [57, 60, 65], [58, 61, 65]];
  chords.forEach((ch, i) => ch && ch.forEach((m) => note(m, t0 + i * beat, (i === 6 ? 1.5 : 0.6) * beat, { duty: 0.125, vol: 0.07, dest: bus })));
  return {
    stop() {
      const n = ctx.currentTime;
      bus.gain.cancelScheduledValues(n); bus.gain.setValueAtTime(bus.gain.value, n);
      bus.gain.linearRampToValueAtTime(0, n + 0.25);
      setTimeout(() => bus.disconnect(), 400);
    },
  };
}

/** A soft, wobbly "psssssh" (for the grave scene). Returns nothing; silent when muted. */
export function psss(dur = 2) {
  if (!ac()) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 2600; f.Q.value = 1.2;
  const wob = ctx.createOscillator(); wob.frequency.value = 7;
  const wobAmt = ctx.createGain(); wobAmt.gain.value = 500;
  wob.connect(wobAmt).connect(f.frequency);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.22, t + 0.15);
  g.gain.setValueAtTime(0.22, t + dur - 0.4);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(sfxBus);
  src.start(t); wob.start(t); src.stop(t + dur + 0.05); wob.stop(t + dur + 0.05);
}

// ───────────── the desk bell ─────────────
export function ding() {
  if (!ac()) return;
  const t = ctx.currentTime;
  [[1567, 0.32], [2350, 0.12], [3920, 0.05]].forEach(([f, v]) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine"; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    o.connect(g).connect(sfxBus);
    o.start(t); o.stop(t + 1.5);
  });
}

// ───────────── music: "Sadie's Snack Shuffle" (original, 4/4, eighth-note grid) ─────────────
const _ = null;
const SONG = {
  A: {
    lead: [76, 79, 84, 79, 81, 79, 76, _, 77, 81, 86, 81, 79, _, 76, 74, 76, 79, 84, 79, 81, 83, 84, _, 86, 84, 83, 79, 84, _, _, _],
    bass: [48, _, 55, _, 48, _, 55, _, 53, _, 60, _, 55, _, 62, _, 48, _, 55, _, 45, _, 52, _, 43, _, 50, _, 48, _, 55, _],
    chords: [[60, 64, 67], [60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67], [57, 60, 64], [67, 71, 74], [60, 64, 67]],
  },
  B: {
    lead: [81, _, 84, 81, 79, _, 76, _, 77, _, 81, 77, 76, _, 74, _, 74, 76, 77, 79, 81, 79, 77, 76, 79, _, 84, _, 84, _, _, _],
    bass: [45, _, 52, _, 45, _, 52, _, 41, _, 48, _, 41, _, 48, _, 43, _, 50, _, 43, _, 50, _, 48, _, 55, _, 48, 55, 60, _],
    chords: [[57, 60, 64], [57, 60, 64], [53, 57, 60], [53, 57, 60], [55, 59, 62], [55, 59, 62], [60, 64, 67], [60, 64, 67]],
  },
};
const ORDER = ["A", "B", "A", "B"];

export const music = {
  playing: false,
  tempo: 150,
  _timer: 0, _step: 0, _next: 0,
  start() {
    if (this.playing || !ac()) return;
    this.playing = true;
    this._step = 0;
    this._next = ctx.currentTime + 0.08;
    const tick = () => {
      while (this._next < ctx.currentTime + 0.15) { this._play(this._step, this._next); this._next += 30 / this.tempo; this._step++; }
    };
    tick();
    this._timer = setInterval(tick, 25);
  },
  stop() {
    this.playing = false;
    clearInterval(this._timer);
  },
  _play(step, t) {
    const sec = SONG[ORDER[Math.floor(step / 32) % ORDER.length]];
    const i = step % 32, e = 30 / this.tempo; // eighth note length
    if (sec.lead[i] != null) {
      let len = 1; while (i + len < 32 && sec.lead[i + len] == null && len < 3) len++;
      note(sec.lead[i], t, e * len * 0.92, { duty: 0.25, vol: 0.5 });
    }
    if (sec.bass[i] != null) note(sec.bass[i], t, e * 1.6, { type: "triangle", vol: 0.9 });
    // twinkly 16th-note arpeggio on the 12.5% pulse channel
    const ch = sec.chords[Math.floor(i / 4)];
    note(ch[(i * 2) % 3] + 12, t, e * 0.45, { duty: 0.125, vol: 0.13 });
    note(ch[(i * 2 + 1) % 3] + 12, t + e / 2, e * 0.45, { duty: 0.125, vol: 0.13 });
    // drums
    if (i % 4 === 0) noise(t, 0.09, { type: "lowpass", freq: 300, vol: 0.9 });
    if (i % 4 === 2) noise(t, 0.08, { type: "bandpass", freq: 2200, q: 1, vol: 0.45 });
    noise(t + e / 2, 0.025, { freq: 8000, vol: 0.18 });
  },
};

// ───────────── sound effects ─────────────
export function chomp(gold = false) {
  if (!ac()) return;
  const t = ctx.currentTime;
  // crunch crunch (+ a little "nom" blip)
  [0, 0.085].forEach((d, k) => {
    noise(t + d, 0.06, { type: "bandpass", freq: 1500 + Math.random() * 900, q: 1.2, vol: 0.9, dest: sfxBus });
    note(k ? 55 : 58, t + d, 0.06, { duty: 0.5, vol: 0.22, slide: k ? 50 : 53, dest: sfxBus });
  });
  if (gold) [88, 91, 96, 100].forEach((m, k) => note(m, t + 0.17 + k * 0.055, 0.07, { duty: 0.25, vol: 0.3, dest: sfxBus }));
}

export function eek() {
  if (!ac()) return;
  const t = ctx.currentTime;
  note(95, t, 0.22, { duty: 0.5, vol: 0.28, slide: 70, dest: sfxBus });
  noise(t + 0.05, 0.35, { freq: 3500, vol: 0.35, dest: sfxBus }); // hiss
}

export function gameOverJingle() {
  if (!ac()) return;
  const t = ctx.currentTime + 0.05;
  [[79, 0], [76, 0.16], [72, 0.32], [67, 0.48]].forEach(([m, d]) => note(m, t + d, 0.15, { duty: 0.25, vol: 0.4, dest: sfxBus }));
  note(60, t + 0.64, 0.6, { duty: 0.5, vol: 0.35, slide: 55, dest: sfxBus });
  note(36, t + 0.64, 0.6, { type: "triangle", vol: 0.6, dest: sfxBus });
}

// ───────────── Sadie's REAL meows ─────────────
// One recording (audio/sadie-meows.mp3) holding 8 meows; these are [start, end, peak] in seconds,
// found by scanning the loudness. Played as slices of one decoded buffer (an "audio sprite").
const MEOWS = [
  [1.04, 1.68, 0.094], [2.68, 3.27, 0.088], [4.42, 5.09, 0.119], [6.11, 6.79, 0.058],
  [7.68, 8.27, 0.107], [9.60, 10.28, 0.107], [12.10, 13.27, 0.063], [14.70, 15.55, 0.083],
];
let meowBuf = null, meowLoading = null, lastMeow = -1;
// Download the file straight away (no audio context needed); decode once sound is unlocked.
let meowBytes = fetch(new URL("../audio/sadie-meows.mp3", import.meta.url)).then((r) => r.arrayBuffer()).catch(() => null);
function loadMeows() {
  if (meowBuf || meowLoading || !ctx) return meowLoading;
  meowLoading = meowBytes
    .then((a) => a || fetch(new URL("../audio/sadie-meows.mp3", import.meta.url)).then((r) => r.arrayBuffer()))
    .then((a) => new Promise((ok, no) => ctx.decodeAudioData(a.slice(0), ok, no)))
    .then((b) => (meowBuf = b))
    .catch(() => { meowLoading = null; meowBytes = Promise.resolve(null); });
  return meowLoading;
}

function realMeow() {
  let i; do { i = Math.floor(Math.random() * MEOWS.length); } while (i === lastMeow && MEOWS.length > 1);
  lastMeow = i;
  const [a, b, peak] = MEOWS[i];
  const start = Math.max(0, a - 0.05), dur = b - a + 0.2;
  const t = ctx.currentTime + 0.02;
  const src = ctx.createBufferSource(); src.buffer = meowBuf;
  const g = ctx.createGain(), level = Math.min(9, 0.75 / peak); // even out quiet & loud meows
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(level, t + 0.03);
  g.gain.setValueAtTime(level, t + dur - 0.12);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(g).connect(sfxBus);
  src.start(t, start, dur);
}

/** A meow from Sadie herself. Only ever her real voice: if it's still loading, she meows as soon
 *  as it's ready (or skips this one if that takes too long). */
export function meow() {
  if (!ac()) return;
  if (meowBuf) return realMeow();
  const asked = performance.now();
  loadMeows()?.then(() => { if (meowBuf && performance.now() - asked < 1500) realMeow(); });
}

// ───────────── intro soundtrack: "Sadie's Theme" ─────────────
// 0–5s: build-up while she walks (synced to the 5s walk in sadie3d.js) → 10K fanfare → title loop.
const INTRO = {
  walk: {
    eighth: 5 / 32, // 4 bars squeezed into the 5-second walk (≈192 bpm)
    lead: [72, _, 76, _, 79, _, 76, 79, 74, _, 77, _, 81, _, 77, 81, 76, _, 79, _, 83, _, 79, 83, 79, 81, 83, 84, 86, 88, 89, 91],
    bass: [48, 60, 48, 60, 48, 60, 48, 60, 50, 62, 50, 62, 50, 62, 50, 62, 52, 64, 52, 64, 52, 64, 52, 64, 43, 55, 43, 55, 43, 55, 47, 59],
    chords: [[60, 64, 67], [60, 64, 67], [62, 65, 69], [62, 65, 69], [64, 67, 71], [64, 67, 71], [67, 71, 74], [67, 71, 74]],
    drums: "walk",
  },
  title: {
    eighth: 0.2, // 150 bpm, loops every 6.4s
    lead: [76, _, 72, 76, 79, _, 76, _, 77, _, 74, 77, 81, _, 79, _, 76, 79, 84, 83, 81, 79, 77, 76, 74, _, 79, _, 72, _, _, _],
    bass: [48, _, 55, _, 52, _, 55, _, 41, _, 48, _, 45, _, 48, _, 45, _, 52, _, 43, _, 50, _, 43, _, 50, _, 48, _, 55, _],
    chords: [[60, 64, 67], [60, 64, 67], [53, 57, 60], [53, 57, 60], [57, 60, 64], [55, 59, 62], [55, 59, 62], [60, 64, 67]],
    drums: "chill",
  },
};

function playSection(sec, t0, dest) {
  const e = sec.eighth;
  for (let i = 0; i < 32; i++) {
    const t = t0 + i * e;
    if (sec.lead[i] != null) {
      let len = 1; while (i + len < 32 && sec.lead[i + len] == null && len < 3) len++;
      note(sec.lead[i], t, e * len * 0.92, { duty: 0.25, vol: 0.5, dest });
    }
    if (sec.bass[i] != null) note(sec.bass[i], t, e * (sec.drums === "walk" ? 0.9 : 1.6), { type: "triangle", vol: 0.9, dest });
    const ch = sec.chords[Math.floor(i / 4)];
    note(ch[(i * 2) % 3] + 12, t, e * 0.45, { duty: 0.125, vol: 0.12, dest });
    note(ch[(i * 2 + 1) % 3] + 12, t + e / 2, e * 0.45, { duty: 0.125, vol: 0.12, dest });
    if (sec.drums === "walk") {
      if (i % 2 === 0) noise(t, 0.08, { type: "lowpass", freq: 300, vol: 0.9, dest });
      if (i % 4 === 2 || (i >= 24 && i % 1 === 0)) noise(t, 0.07, { type: "bandpass", freq: 2200, q: 1, vol: i >= 24 ? 0.25 + (i - 24) * 0.04 : 0.45, dest }); // snare roll into the fanfare
      noise(t + e / 2, 0.02, { freq: 8000, vol: 0.15, dest });
    } else {
      if (i % 8 === 0) noise(t, 0.09, { type: "lowpass", freq: 280, vol: 0.8, dest });
      if (i % 8 === 4) noise(t, 0.07, { type: "bandpass", freq: 2000, q: 1, vol: 0.3, dest });
      if (i % 2 === 1) noise(t, 0.02, { freq: 8000, vol: 0.12, dest });
    }
  }
  return t0 + 32 * e;
}

function fanfare(t, dest) {
  // TA-DA! big C major hit, then a little "ta-da-daaa"
  [[84, 0.5], [79, 0.35], [76, 0.35]].forEach(([m, v]) => note(m, t, 0.45, { duty: 0.5, vol: v, dest }));
  note(36, t, 0.5, { type: "triangle", vol: 1, dest });
  noise(t, 0.9, { freq: 5000, vol: 0.5, dest }); // crash
  noise(t, 0.12, { type: "lowpass", freq: 250, vol: 1, dest });
  [[79, 0.55], [84, 0.66], [88, 0.77]].forEach(([m, d]) => note(m, t + d, 0.1, { duty: 0.25, vol: 0.45, dest }));
  note(91, t + 0.88, 0.75, { duty: 0.25, vol: 0.5, dest });
  [72, 76, 79].forEach((m) => note(m, t + 0.88, 0.75, { duty: 0.125, vol: 0.18, dest }));
  note(48, t + 0.88, 0.75, { type: "triangle", vol: 0.9, dest });
  return t + 1.7;
}

/** Call from a tap/click (so the browser allows sound) to get the audio engine ready early. */
export function unlockAudio() { ac(); loadMeows(); }

/** Starts the intro soundtrack. Returns { stop() }. */
export function startIntroMusic() {
  if (!ac()) return { stop() {} };
  const bus = ctx.createGain();
  bus.gain.value = 0.17;
  bus.connect(master);
  const t0 = ctx.currentTime + 0.05;
  let next = fanfare(playSection(INTRO.walk, t0, bus), bus);
  // title theme: 3 loops (~20s), then fade out so it never drones on forever
  let loops = 0;
  const timer = setInterval(() => {
    if (next - ctx.currentTime > 2) return;
    if (loops++ < 3) next = playSection(INTRO.title, next, bus);
    else { clearInterval(timer); bus.gain.setValueAtTime(bus.gain.value, next - 3); bus.gain.linearRampToValueAtTime(0, next); }
  }, 500);
  return {
    stop(fade = 0.4) {
      clearInterval(timer);
      const t = ctx.currentTime;
      bus.gain.setValueAtTime(bus.gain.value, t);
      bus.gain.linearRampToValueAtTime(0, t + fade);
      setTimeout(() => bus.disconnect(), fade * 1000 + 100);
    },
  };
}
