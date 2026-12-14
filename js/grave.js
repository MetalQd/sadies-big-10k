// The graveyard: a pixel gravestone for knocked-out players, and a little scene where
// Sadie strolls up, turns around and "waters" it. Plain 2D canvas, drawn on a 240x180
// pixel grid and scaled up 2x so the name on the stone stays crisp.
import { meow, psss, funeralMarch } from "./sound.js";

const S = 2;            // canvas pixels per art pixel
const W = 240, H = 180; // art grid
const GROUND = 147;
const STONE = { x: 148, y: 51, w: 80, h: 96 };

// ---------- Sadie, side view (72x42), built from shapes then snapped to a pixel palette ----------
const SW = 72, SH = 42;
const C = {
  out: "#1a0f09",   // outline
  fur: "#4a2d1f",   // deep chocolate (Burmese sable)
  rim: "#6e4632",   // light catching her back
  dark: "#2a1810",  // ears, paws, tail tip
  ear: "#d98a9c",   // inner ear
  eye: "#d4dc6a",   // yellow-green
  pupil: "#140c07",
  shine: "#ffffff",
  blush: "#ff9fbf",
  nose: "#3a2218",
  collar: "#ff8fb8",
  bell: "#ffc6dc",   // her pink bell
};
const SNAP = Object.values(C).map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);

/**
 * One frame of Sadie facing right.
 * @param {{ step?: number, tail?: "curl"|"up", smug?: boolean }} o
 *   step: walk phase 0..3 (legs), tail: curled or straight up (spraying), smug: eyes shut "^"
 */
function makeSadie({ step = 0, tail = "curl", smug = false, wag = 0 } = {}) {
  const c = document.createElement("canvas");
  c.width = SW; c.height = SH;
  const g = c.getContext("2d");
  const fill = (col, f) => { g.fillStyle = col; g.beginPath(); f(); g.fill(); };
  const ell = (x, y, rx, ry) => g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  const tri = (a, b, d) => { g.moveTo(...a); g.lineTo(...b); g.lineTo(...d); g.closePath(); };

  // tail
  g.lineCap = "round"; g.lineWidth = 4.2; g.strokeStyle = C.fur;
  g.beginPath(); g.moveTo(15, 22);
  if (tail === "up") g.bezierCurveTo(12 + wag, 14, 12 - wag, 6, 13 + wag, 1);
  else g.bezierCurveTo(4, 20, 2 + wag, 10, 7 + wag, 3);
  g.stroke();
  // tail tip a shade darker
  g.strokeStyle = C.dark; g.lineWidth = 4;
  g.beginPath();
  if (tail === "up") { g.moveTo(13 + wag, 4); g.lineTo(13 + wag, 1); } else { g.moveTo(5 + wag * 0.8, 6); g.lineTo(7 + wag, 3); }
  g.stroke();

  // legs: back pair and front pair, swinging in opposite directions
  const swing = [0, 2, 0, -2][step % 4];
  const leg = (x, dx) => { fill(C.fur, () => g.roundRect(x + dx, 26, 5, 12, 2)); fill(C.dark, () => g.roundRect(x + dx - 0.5, 36, 6, 3, 1.5)); };
  leg(18, -swing); leg(25, swing); leg(41, swing); leg(48, -swing);

  // body (chonky "brick wrapped in silk") + chest
  fill(C.fur, () => ell(33, 23, 21, 9.5));
  fill(C.fur, () => ell(47, 22, 9, 9.5));

  // collar: a band round her neck (the head covers the top of it)
  g.strokeStyle = C.collar; g.lineWidth = 3.4; g.lineCap = "butt";
  g.beginPath(); g.moveTo(44.5, 14); g.lineTo(50.5, 28.5); g.stroke();

  // head
  fill(C.dark, () => { tri([46, 10], [49, 0.5], [55, 7]); });
  fill(C.dark, () => { tri([56, 6], [62, 0], [64, 9]); });
  fill(C.ear, () => { tri([48.5, 8], [49.8, 3], [53, 7]); });
  fill(C.ear, () => { tri([58, 6.5], [61.5, 3], [62.5, 8.5]); });
  fill(C.fur, () => ell(56, 14, 11, 9.5));
  fill(C.fur, () => ell(63.5, 17, 6, 4.5)); // muzzle

  // bell hanging at her throat
  fill(C.bell, () => ell(51.5, 30.5, 2.4, 2.4));
  fill(C.dark, () => g.rect(51, 31.5, 1, 1.5));

  // face
  fill(C.blush, () => ell(59, 19.5, 2.3, 1.3));
  fill(C.nose, () => ell(69, 15.5, 1.4, 1.2));
  if (smug) {
    g.strokeStyle = C.out; g.lineWidth = 1.2; g.lineCap = "square";
    g.beginPath(); g.moveTo(57.5, 15); g.lineTo(60, 12.5); g.lineTo(62.5, 15); g.stroke();
  } else {
    fill(C.eye, () => ell(60, 13.5, 2.8, 2.8));
    fill(C.pupil, () => g.rect(59.6, 11, 1.4, 5));
    fill(C.shine, () => g.rect(58.2, 11.6, 1, 1));
  }

  // snap to the palette so it stays real pixel art (no blurry edges)
  const img = g.getImageData(0, 0, SW, SH), d = img.data;
  const solid = new Uint8Array(SW * SH);
  for (let i = 0; i < SW * SH; i++) {
    const o = i * 4;
    if (d[o + 3] < 110) { d[o + 3] = 0; continue; }
    let best = 0, bd = 1e9;
    SNAP.forEach(([r, gg, b], k) => { const dd = (d[o] - r) ** 2 + (d[o + 1] - gg) ** 2 + (d[o + 2] - b) ** 2; if (dd < bd) { bd = dd; best = k; } });
    [d[o], d[o + 1], d[o + 2], d[o + 3]] = [...SNAP[best], 255];
    solid[i] = 1;
  }
  const at = (x, y) => x >= 0 && y >= 0 && x < SW && y < SH && solid[y * SW + x];
  const set = (i, [r, gg, b]) => { const o = i * 4; d[o] = r; d[o + 1] = gg; d[o + 2] = b; d[o + 3] = 255; };
  const furRGB = SNAP[1], rimRGB = SNAP[2], outRGB = SNAP[0];
  // rim light: fur pixels with open sky above them
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
    const i = y * SW + x, o = i * 4;
    if (solid[i] && !at(x, y - 1) && d[o] === furRGB[0] && d[o + 1] === furRGB[1] && d[o + 2] === furRGB[2]) set(i, rimRGB);
  }
  // 1px dark outline all round
  const edge = [];
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
    if (at(x, y)) continue;
    if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) edge.push(y * SW + x);
  }
  edge.forEach((i) => set(i, outRGB));
  g.putImageData(img, 0, 0);
  return c;
}

let FR = null;
function frames() {
  if (FR) return FR;
  FR = {
    walk: [0, 1, 2, 3].map((step) => makeSadie({ step, wag: [0, 1, 0, -1][step] })),
    stand: makeSadie(),
    up: [makeSadie({ tail: "up", smug: true, wag: -1 }), makeSadie({ tail: "up", smug: true, wag: 1 })],
    alert: makeSadie({ tail: "up" }),
    smug: makeSadie({ smug: true }),
    smugWalk: [0, 1, 2, 3].map((step) => makeSadie({ step, smug: true, wag: [0, 1, 0, -1][step] })),
  };
  return FR;
}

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
  const F = frames();

  // fixed scenery (seeded so it doesn't jump around between replays)
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const stars = Array.from({ length: 30 }, () => ({ x: rnd() * W, y: rnd() * 78, p: rnd() * 6, big: rnd() > 0.8 }));
  const tufts = Array.from({ length: 40 }, () => ({ x: Math.floor(rnd() * W), h: 1 + Math.floor(rnd() * 3) }));
  const specks = Array.from({ length: 50 }, () => ({ x: Math.floor(rnd() * W), y: GROUND + 3 + Math.floor(rnd() * (H - GROUND - 4)) }));

  function sadie(img, x, y, flip) {
    ctx.save();
    if (flip) { ctx.translate((Math.round(x) + SW) * S, Math.round(y) * S); ctx.scale(-1, 1); }
    else ctx.translate(Math.round(x) * S, Math.round(y) * S);
    ctx.drawImage(img, 0, 0, SW * S, SH * S);
    ctx.restore();
  }

  function drawStone(wet) {
    const { x, y, w, h } = STONE;
    const r = 21; // arch radius
    for (let yy = 0; yy < h; yy++) {
      let inset = 0;
      if (yy < r) inset = Math.round(r - Math.sqrt(r * r - (r - yy) * (r - yy)));
      const x0 = x + inset, x1 = x + w - inset;
      px(x0, y + yy, x1 - x0, 1, "#4b4458");
      if (yy > 0) {
        px(x0 + 1, y + yy, x1 - x0 - 2, 1, "#b3abc4");
        px(x0 + 1, y + yy, 3, 1, "#cfc9dd");
        px(x1 - 4, y + yy, 3, 1, "#948ca8");
      }
    }
    // a few speckles + a crack, because it's been a rough week
    [[12, 30], [60, 22], [25, 80], [52, 70], [16, 60], [66, 44]].forEach(([a, b]) => px(x + a, y + b, 1, 1, "#9c94b0"));
    [[64, 76], [65, 77], [65, 78], [66, 79], [66, 80], [65, 81], [66, 82]].forEach(([a, b]) => px(x + a, y + b, 1, 1, "#7d7592"));
    if (wet > 0) {
      const ww = Math.round(6 + wet * 12), hh = Math.round(4 + wet * 18);
      ctx.globalAlpha = 0.5;
      px(x + 1, GROUND - hh - 3, ww, hh, "#d8c24a");
      px(x + 1, GROUND - hh - 6, Math.round(ww * 0.6), 3, "#d8c24a");
      ctx.globalAlpha = 1;
    }
  }

  function stoneText() {
    const cx = (STONE.x + STONE.w / 2) * S;
    const maxW = (STONE.w - 12) * S;
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    ctx.fillStyle = "#4b4458";
    ctx.font = '16px "Press Start 2P", monospace';
    ctx.fillText("R.I.P.", cx, (STONE.y + 12) * S);
    let size = 14, label = name;
    for (; size >= 8; size--) { ctx.font = `${size}px "Press Start 2P", monospace`; if (ctx.measureText(label).width <= maxW) break; }
    if (size < 8) { size = 8; ctx.font = `8px "Press Start 2P", monospace`; while (label.length > 1 && ctx.measureText(label + "…").width > maxW) label = label.slice(0, -1); label += "…"; }
    ctx.fillStyle = "#2a1f33";
    ctx.fillText(label, cx, (STONE.y + 33) * S);
    ctx.fillStyle = "#4b4458";
    ctx.font = '12px "Press Start 2P", monospace';
    ctx.fillText(Number(steps || 0).toLocaleString(), cx, (STONE.y + 54) * S);
    ctx.font = '8px "Press Start 2P", monospace';
    ctx.fillText("STEPS", cx, (STONE.y + 66) * S);
  }

  function bubble(text, x, y) {
    ctx.font = '12px "Press Start 2P", monospace';
    const tw = Math.ceil(ctx.measureText(text).width / S) + 9;
    px(x - 1, y - 1, tw + 2, 16, "#2a1f33");
    px(x, y, tw, 14, "#fffaf3");
    px(x + 6, y + 14, 4, 3, "#2a1f33"); px(x + 7, y + 14, 2, 2, "#fffaf3");
    ctx.fillStyle = "#e0457b"; ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.fillText(text, (x + 5) * S, (y + 4) * S);
  }

  // ---------- timeline ----------
  const STOP_X = STONE.x - SW - 14;   // 2D backup: where she stands (sprite's left edge)
  const STAND_CX = STONE.x - 62;      // 3D Sadie: where her paws stop
  const T = { walkIn: 0.4, arrive: 3.0, turn: 3.5, sprayOn: 3.9, sprayOff: 6.3, mrow: 6.6, leave: 7.6, end: 10 };
  let tune = null, t0 = 0, last = 0, spawn = 0, raf = 0, drops = [], drips = [], puddle = 0, wet = 0, sounded = {}, finished = false;

  function reset() { tune?.stop(); tune = funeralMarch(); t0 = last = performance.now(); spawn = 0; drops = []; drips = []; puddle = 0; wet = 0; sounded = {}; finished = false; }

  function frame(now) {
    if (!canvas.isConnected) { tune?.stop(); actor?.dispose(); actor = null; return; } // modal closed
    const t = (now - t0) / 1000;
    const dt = Math.min(0.1, (now - last) / 1000); last = now; // real time, so slow phones get the same puddle

    // sky
    const g = ctx.createLinearGradient(0, 0, 0, GROUND * S);
    g.addColorStop(0, "#9c8cff"); g.addColorStop(0.65, "#ffb8d4"); g.addColorStop(1, "#ffd9c2");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W * S, GROUND * S);
    stars.forEach((s) => {
      if (Math.sin(t * 2 + s.p) < -0.3) return;
      px(s.x, s.y, 1, 1, "#fff6c9");
      if (s.big) { px(s.x - 1, s.y, 1, 1, "#fff0a8"); px(s.x + 1, s.y, 1, 1, "#fff0a8"); px(s.x, s.y - 1, 1, 1, "#fff0a8"); px(s.x, s.y + 1, 1, 1, "#fff0a8"); }
    });
    // moon
    for (let yy = -9; yy <= 9; yy++) for (let xx = -9; xx <= 9; xx++) {
      if (xx * xx + yy * yy > 81 || (xx - 4) ** 2 + (yy + 3) ** 2 <= 52) continue;
      px(39 + xx, 27 + yy, 1, 1, xx * xx + yy * yy > 64 ? "#ffe27a" : "#fff3b0");
    }
    // ground
    px(0, GROUND, W, H - GROUND, "#7ccf9a");
    px(0, GROUND, W, 1, "#5fae7c");
    specks.forEach((s) => px(s.x, s.y, 1, 1, "#6cbf8a"));
    tufts.forEach((tf) => { px(tf.x, GROUND - tf.h, 1, tf.h, "#5fae7c"); if (tf.h > 2) px(tf.x + 1, GROUND - 2, 1, 2, "#5fae7c"); });
    // dirt mound in front of the stone
    px(STONE.x - 6, GROUND - 1, STONE.w + 12, 4, "#8a5a44");
    px(STONE.x - 3, GROUND - 2, STONE.w + 6, 1, "#a06d54");
    // flowers
    [[STONE.x + 9, "#ff8fb8"], [STONE.x + STONE.w - 12, "#ffe27a"], [STONE.x + 33, "#d68fd6"]].forEach(([fx, c]) => {
      px(fx, GROUND - 8, 1, 7, "#4f9a6a"); px(fx + 1, GROUND - 5, 2, 1, "#4f9a6a");
      px(fx - 1, GROUND - 10, 3, 1, c); px(fx, GROUND - 11, 1, 3, c); px(fx, GROUND - 10, 1, 1, "#fff3b0");
    });

    drawStone(wet);
    stoneText();

    // puddle
    if (puddle > 0) {
      const pw = Math.round(puddle * 45);
      px(STONE.x - pw + 3, GROUND, pw, 3, "#f2d64b");
      if (pw > 10) px(STONE.x - pw + 7, GROUND + 3, pw - 9, 1, "#d8bd33");
      if (pw > 6) px(STONE.x - pw + 7, GROUND + 1, 4, 1, "#fff6b0"); // shine
    }

    // Sadie: the real 3D model if it loaded, otherwise the 2D backup sprite
    let ox, oy, headX, headY;
    if (actor) {
      // cx = where her paws are, along the ground
      let cx, face = 1, walk = false, tailUp = false, shiver = 0, eyes = 1, chinUp = false;
      if (t < T.walkIn) cx = -40;
      else if (t < T.arrive) { cx = -40 + ((t - T.walkIn) / (T.arrive - T.walkIn)) * (STAND_CX + 40); walk = true; }
      else if (t < T.turn) cx = STAND_CX;
      else if (t < T.leave) {
        cx = STAND_CX;
        const u = Math.min(1, (t - T.turn) / 0.35);
        face = 1 - 2 * (u * u * (3 - 2 * u)); // turns round through facing you
        if (t >= T.sprayOn - 0.15 && t < T.sprayOff) { tailUp = true; shiver = Math.floor(t * 12) % 2 ? 1 : -1; eyes = 0.35; }
        else if (t >= T.sprayOff) eyes = 0.35;
      } else { cx = STAND_CX - (t - T.leave) * 50; face = -1; walk = true; eyes = 0.35; }
      const { foot, rear } = actor.render({ t, walk, face, tailUp, shiver, eyes, chinUp });
      const dx = Math.round(cx - foot[0]), dy = Math.round(GROUND + 1 - foot[1]);
      ctx.drawImage(actor.canvas, dx * S, dy * S, actor.w * S, actor.h * S);
      ox = dx + rear[0]; oy = dy + rear[1];
      headX = cx; headY = GROUND - 86;
    } else {
      const y = GROUND - SH + 3;
      let x, flip = false, img = F.stand, shake = 0;
      const walkIdx = (fps) => Math.floor(t * fps) % 4;
      if (t < T.walkIn) { x = -SW - 2; }
      else if (t < T.arrive) { x = -SW + ((t - T.walkIn) / (T.arrive - T.walkIn)) * (STOP_X + SW); img = F.walk[walkIdx(8)]; }
      else if (t < T.turn) { x = STOP_X; }
      else if (t < T.leave) {
        x = STOP_X; flip = true;
        if (t < T.sprayOn) img = F.alert;
        else if (t < T.sprayOff) { img = F.up[Math.floor(t * 12) % 2]; shake = Math.floor(t * 12) % 2; }
        else img = F.smug;
      } else { x = STOP_X - (t - T.leave) * 50; flip = true; img = F.smugWalk[walkIdx(9)]; }
      sadie(img, x + shake, y, flip);
      ox = STOP_X + SW - 15; oy = y + 25; headX = x + 20; headY = y - 16;
    }
    if (t >= T.turn + 0.15 && t < T.sprayOn) bubble("!", headX + 8, headY);
    if (t >= T.mrow && t < T.leave + 0.6) bubble("MROW~", Math.max(2, headX - 30), headY);

    // the stream (facing left, her back end is towards the stone)
    if (t >= T.sprayOn && t < T.sprayOff) {
      for (spawn += dt * 220; spawn >= 1; spawn--) drops.push({ x: ox, y: oy, vx: 92 + Math.random() * 14, vy: -62 - Math.random() * 14 });
      wet = Math.min(1, wet + dt * 0.45);
    }
    drops = drops.filter((d) => {
      d.x += d.vx * dt; d.vy += 255 * dt; d.y += d.vy * dt;
      if (d.x >= STONE.x + 1) { drips.push({ x: STONE.x + 1 + Math.floor(Math.random() * 4), y: d.y }); return false; }
      if (d.y >= GROUND) { puddle = Math.min(1, puddle + 0.008); return false; }
      px(d.x, d.y, 1, 1, "#f2d64b");
      return true;
    });
    drips = drips.filter((d) => {
      d.y += 39 * dt;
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

  let started = false, actor = null;
  const go = () => { if (started) return; started = true; reset(); raf = requestAnimationFrame(frame); };
  // wait for the pixel font (so the name isn't in a fallback font) and the 3D Sadie, but not forever
  const font = document.fonts?.load ? document.fonts.load('16px "Press Start 2P"').catch(() => {}) : Promise.resolve();
  const model = import("./sadie3d.js").then((m) => { actor = m.createSadieActor(128, 88, 26); }).catch((err) => console.warn("3D Sadie unavailable, using 2D", err));
  Promise.all([font, model]).then(go);
  setTimeout(go, 2500);

  return {
    replay() { reset(); if (!raf) raf = requestAnimationFrame(frame); },
    stop() { cancelAnimationFrame(raf); raf = 0; tune?.stop(); actor?.dispose(); actor = null; },
  };
}
