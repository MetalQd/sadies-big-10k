// The graveyard: a pixel gravestone for knocked-out players, and a little scene where
// Sadie strolls up, turns around and "waters" it. Plain 2D canvas, drawn on a 160x120
// pixel grid and scaled up 3x so the name on the stone stays crisp.
import { SADIE_PALETTE as PAL } from "./sprite.js";
import { meow, psss } from "./sound.js";

const S = 3;            // canvas pixels per art pixel
const W = 160, H = 120; // art grid
const GROUND = 98;
const STONE = { x: 98, y: 34, w: 54, h: 64 };

// ---------- Sadie, side view, facing right (22x12) ----------
const BODY = [
  "...............D....D...",
  "..D...........DID..DID..",
  "..D...........BBBBBBBBB.",
  "..B..........BBBBBBBBBB.",
  "..B..........BBBBWPEBBB.",
  "...B.........BBBBEPEBBBN",
  "...B.........BBBBKKBBBB.",
  "....BBBBBBBBBBBBBBBBBBB.",
  "....BBBBBBBBBBBBCCCCCC..",
  "....BBBBBBBBBBBBBBYYBB..",
  "....BBBBBBBBBBBBBBBBB...",
  "....BBBBBBBBBBBBBBBB....",
];
const LEGS_A = ["....BB.BB.......BB.BB...", "....DD.DD.......DD.DD..."];
const LEGS_B = [".....BB.BB....BB.BB.....", ".....DD.DD....DD.DD....."];
// eyes shut into a happy "^", very pleased with herself
const SMUG = BODY.map((r, i) => (i === 4 ? r.replace("WPE", "BDB") : i === 5 ? r.replace("EPE", "DBD") : r));
const K = 2;                        // Sadie is drawn at 2x so she holds her own next to the stone
const SPR_W = 24 * K, SPR_H = 14 * K;

// ---------- leaderboard icon ----------
const ICON = [
  "..GGG..",
  ".GLLLG.",
  "GLLDLLG",
  "GLDDDLG",
  "GLLDLLG",
  "GLLLLLG",
  "GLLLLLG",
  "GGGGGGG",
  "MMMMMMM",
];
const ICON_PAL = { G: "#4b4458", L: "#c3bcd3", D: "#6d6680", M: "#5fae7c" };
let iconURL = null;
/** A tiny pixel gravestone as a data: URL (cached). Scale it with CSS + image-rendering: pixelated. */
export function graveIcon() {
  if (iconURL) return iconURL;
  const c = document.createElement("canvas");
  c.width = ICON[0].length; c.height = ICON.length;
  const x = c.getContext("2d");
  ICON.forEach((row, y) => [...row].forEach((ch, i) => { if (ICON_PAL[ch]) { x.fillStyle = ICON_PAL[ch]; x.fillRect(i, y, 1, 1); } }));
  return (iconURL = c.toDataURL());
}

// ---------- the scene ----------
/**
 * Plays the grave scene on a canvas.
 * @param {HTMLCanvasElement} canvas
 * @param {{ name: string, steps: number, onDone?: () => void }} who
 * @returns {{ replay(): void, stop(): void }}
 */
export function playGrave(canvas, { name, steps, onDone }) {
  canvas.width = W * S; canvas.height = H * S;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  const px = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x) * S, Math.round(y) * S, w * S, h * S); };

  // fixed scenery: stars + grass tufts + flowers (seeded so they don't jump around)
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const stars = Array.from({ length: 18 }, () => ({ x: rnd() * W, y: rnd() * 50, p: rnd() * 6 }));
  const tufts = Array.from({ length: 22 }, () => ({ x: Math.floor(rnd() * W), h: 1 + Math.floor(rnd() * 2) }));

  function sprite(rows, legs, x, y, flip, shake = 0) {
    const all = [...rows, ...legs];
    all.forEach((row, r) => {
      for (let i = 0; i < row.length; i++) {
        const ch = row[i];
        if (ch === "." || !PAL[ch]) continue;
        const col = flip ? row.length - 1 - i : i;
        px(x + col * K + shake, y + r * K, K, K, PAL[ch]);
      }
    });
  }

  function drawStone(wet) {
    const { x, y, w, h } = STONE;
    const r = 14; // arch radius in art pixels
    for (let yy = 0; yy < h; yy++) {
      let inset = 0;
      if (yy < r) inset = Math.round(r - Math.sqrt(r * r - (r - yy) * (r - yy)));
      const x0 = x + inset, x1 = x + w - inset;
      px(x0, y + yy, x1 - x0, 1, "#4b4458");                         // outline
      if (yy > 0) {
        px(x0 + 1, y + yy, x1 - x0 - 2, 1, "#b3abc4");               // stone
        px(x0 + 1, y + yy, 2, 1, "#cfc9dd");                          // lit edge
        px(x1 - 3, y + yy, 2, 1, "#948ca8");                          // shadow edge
      }
    }
    // a little crack, because it's been a rough week
    [[x + 44, y + 50], [x + 45, y + 51], [x + 45, y + 52], [x + 46, y + 53], [x + 45, y + 54]].forEach(([a, b]) => px(a, b, 1, 1, "#7d7592"));
    // wet patch where Sadie aimed
    if (wet > 0) {
      const ww = Math.round(4 + wet * 8), hh = Math.round(3 + wet * 12);
      ctx.globalAlpha = 0.55;
      px(x + 1, GROUND - hh - 2, ww, hh, "#d8c24a");
      ctx.globalAlpha = 1;
    }
  }

  function stoneText() {
    const cx = (STONE.x + STONE.w / 2) * S;
    const maxW = (STONE.w - 8) * S;
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    ctx.fillStyle = "#4b4458";
    ctx.font = '15px "Press Start 2P", monospace';
    ctx.fillText("R.I.P.", cx, (STONE.y + 8) * S);
    // name: shrink to fit, then trim
    let size = 15, label = name;
    for (; size >= 8; size--) { ctx.font = `${size}px "Press Start 2P", monospace`; if (ctx.measureText(label).width <= maxW) break; }
    if (size < 8) { size = 8; ctx.font = `8px "Press Start 2P", monospace`; while (label.length > 1 && ctx.measureText(label + "…").width > maxW) label = label.slice(0, -1); label += "…"; }
    ctx.fillStyle = "#2a1f33";
    ctx.fillText(label, cx, (STONE.y + 22) * S);
    ctx.fillStyle = "#4b4458";
    ctx.font = '12px "Press Start 2P", monospace';
    ctx.fillText(Number(steps || 0).toLocaleString(), cx, (STONE.y + 36) * S);
    ctx.font = '9px "Press Start 2P", monospace';
    ctx.fillText("STEPS", cx, (STONE.y + 44) * S);
  }

  function bubble(text, x, y) {
    ctx.font = '12px "Press Start 2P", monospace';
    const tw = Math.ceil(ctx.measureText(text).width / S) + 6;
    px(x - 1, y - 1, tw + 2, 12, "#2a1f33");
    px(x, y, tw, 10, "#fffaf3");
    px(x + 4, y + 10, 3, 2, "#2a1f33"); px(x + 5, y + 10, 1, 1, "#fffaf3");
    ctx.fillStyle = "#e0457b"; ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.fillText(text, (x + 3) * S, (y + 2) * S + 1);
  }

  // ---------- timeline ----------
  const STOP_X = STONE.x - SPR_W - 10;                 // where she stands (sprite's left edge)
  const T = { walkIn: 0.4, arrive: 3.0, turn: 3.5, sprayOn: 3.9, sprayOff: 6.3, mrow: 6.6, leave: 7.6, end: 10 };
  let t0 = 0, last = 0, spawn = 0, raf = 0, drops = [], drips = [], puddle = 0, wet = 0, sounded = {}, finished = false;

  function reset() { t0 = last = performance.now(); spawn = 0; drops = []; drips = []; puddle = 0; wet = 0; sounded = {}; finished = false; }

  function frame(now) {
    if (!canvas.isConnected) return; // modal closed
    const t = (now - t0) / 1000;
    const dt = Math.min(0.1, (now - last) / 1000); last = now; // real time, so slow phones get the same puddle

    // sky
    const g = ctx.createLinearGradient(0, 0, 0, GROUND * S);
    g.addColorStop(0, "#9c8cff"); g.addColorStop(0.65, "#ffb8d4"); g.addColorStop(1, "#ffd9c2");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W * S, GROUND * S);
    stars.forEach((s) => { if (Math.sin(t * 2 + s.p) > -0.3) px(s.x, s.y, 1, 1, "#fff6c9"); });
    // moon
    for (let yy = -6; yy <= 6; yy++) for (let xx = -6; xx <= 6; xx++) if (xx * xx + yy * yy <= 36 && (xx - 3) ** 2 + (yy + 2) ** 2 > 22) px(26 + xx, 18 + yy, 1, 1, "#fff3b0");
    // ground
    px(0, GROUND, W, H - GROUND, "#7ccf9a");
    px(0, GROUND, W, 1, "#5fae7c");
    tufts.forEach((tf) => px(tf.x, GROUND - tf.h, 1, tf.h, "#5fae7c"));
    // dirt mound in front of the stone
    px(STONE.x - 4, GROUND - 1, STONE.w + 8, 3, "#8a5a44");
    px(STONE.x - 2, GROUND - 2, STONE.w + 4, 1, "#a06d54");
    // flowers
    [[STONE.x + 6, "#ff8fb8"], [STONE.x + STONE.w - 8, "#ffe27a"], [STONE.x + 22, "#d68fd6"]].forEach(([fx, c]) => {
      px(fx, GROUND - 5, 1, 4, "#4f9a6a"); px(fx - 1, GROUND - 6, 3, 1, c); px(fx, GROUND - 7, 1, 3, c);
    });

    drawStone(wet);
    stoneText();

    // puddle
    if (puddle > 0) {
      const pw = Math.round(puddle * 30);
      px(STONE.x - pw + 2, GROUND, pw, 2, "#f2d64b");
      if (pw > 8) px(STONE.x - pw + 5, GROUND + 2, pw - 6, 1, "#d8bd33");
      if (pw > 4) px(STONE.x - pw + 5, GROUND, 3, 1, "#fff6b0"); // shine
    }

    // Sadie
    const y = GROUND - SPR_H;
    let x, flip = false, rows = BODY, legs = LEGS_A, shake = 0;
    if (t < T.walkIn) { x = -SPR_W - 2; }
    else if (t < T.arrive) {
      x = -SPR_W + ((t - T.walkIn) / (T.arrive - T.walkIn)) * (STOP_X + SPR_W);
      legs = Math.floor(t * 6) % 2 ? LEGS_A : LEGS_B;
    } else if (t < T.turn) { x = STOP_X; }
    else if (t < T.leave) {
      x = STOP_X; flip = true;
      if (t >= T.sprayOn - 0.2 && t < T.sprayOff) shake = Math.floor(t * 12) % 2 ? 1 : 0; // tail-up shiver
      if (t >= T.sprayOn && t < T.mrow + 0.9) rows = SMUG;
    } else {
      x = STOP_X - (t - T.leave) * 34; flip = true;
      legs = Math.floor(t * 7) % 2 ? LEGS_A : LEGS_B;
      rows = SMUG;
    }
    // facing left, her back end is on the right side of the sprite
    sprite(rows, legs, x, y, flip, shake);
    if (t >= T.turn + 0.15 && t < T.sprayOn) bubble("!", STOP_X + 30, y - 12);
    if (t >= T.mrow && t < T.leave + 0.6) bubble("MROW~", Math.max(2, x - 4), y - 12);

    // the stream
    const ox = STOP_X + 20 * K, oy = y + 9 * K;
    if (t >= T.sprayOn && t < T.sprayOff) {
      for (spawn += dt * 180; spawn >= 1; spawn--) drops.push({ x: ox, y: oy, vx: 62 + Math.random() * 10, vy: -42 - Math.random() * 10 });
      wet = Math.min(1, wet + dt * 0.45);
    }
    drops = drops.filter((d) => {
      d.x += d.vx * dt; d.vy += 170 * dt; d.y += d.vy * dt;
      if (d.x >= STONE.x + 1) { drips.push({ x: STONE.x + 1 + Math.floor(Math.random() * 3), y: d.y }); return false; }
      if (d.y >= GROUND) { puddle = Math.min(1, puddle + 0.008); return false; }
      px(d.x, d.y, 1, 1, "#f2d64b");
      return true;
    });
    drips = drips.filter((d) => {
      d.y += 26 * dt;
      if (d.y >= GROUND) { puddle = Math.min(1, puddle + 0.012); return false; }
      px(d.x, d.y, 1, 1, "#e8cf45");
      return true;
    });

    // sounds
    if (t >= T.sprayOn && !sounded.psss) { sounded.psss = 1; psss(T.sprayOff - T.sprayOn); }
    if (t >= T.mrow && !sounded.mrow) { sounded.mrow = 1; meow(); }
    if (t >= T.end && !finished) { finished = true; onDone?.(); }

    raf = requestAnimationFrame(frame);
  }

  let started = false;
  const go = () => { if (started) return; started = true; reset(); raf = requestAnimationFrame(frame); };
  // wait for the pixel font so the name on the stone isn't drawn in a fallback font
  (document.fonts?.load ? document.fonts.load('15px "Press Start 2P"').catch(() => {}) : Promise.resolve()).then(go);
  setTimeout(go, 800);

  return {
    replay() { reset(); if (!raf) raf = requestAnimationFrame(frame); },
    stop() { cancelAnimationFrame(raf); raf = 0; },
  };
}
