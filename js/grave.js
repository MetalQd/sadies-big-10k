// The graveyard: a pixel gravestone for knocked-out players, and a little scene where
// Sadie strolls up, poops on it, hops on top, naps, and lets them know they got LUGGED.
// Plain 2D canvas on a 240x180 pixel grid, scaled 2x; Sadie herself is the real 3D model
// (sadie3d.js) rendered at the same pixel size and pasted in each frame.
import { meow, ding, funeralMarch, plop, boing, thud } from "./sound.js";
import { drawSprite } from "./sprite.js";

const S = 2;            // canvas pixels per art pixel
const W = 240, H = 180; // art grid
const GROUND = 147;
const STONE = { x: 148, y: 51, w: 80, h: 96 };
const TOP_X = STONE.x + STONE.w / 2; // the flat bit on top of the stone
const FONT = '"Press Start 2P", monospace';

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

const HEART = [".PP.PP.", "PWPPPPP", "PPPPPPP", ".PPPPP.", "..PPP..", "...P..."];
const HEART_PAL = { P: "#ff6f9f", W: "#ffd3e2" };

// ---------- the scene ----------
// seconds from the start
const T = {
  walkIn: 0.4, arrive: 3.0, turn: 3.0, squat: 3.5, poops: [3.9, 4.35, 4.8], stand: 5.2,
  turnBack: 5.4, crouch: 5.8, jump: 6.05, land: 6.6, faceYou: 6.7, sleep: 7.05,
  words: [7.8, 8.35, 8.9], zoom: 10.4, zoomEnd: 11.6, wake: 11.9, heart: 12.1, end: 13.5,
};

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

  // fixed scenery (seeded so it doesn't jump around between replays)
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const stars = Array.from({ length: 30 }, () => ({ x: rnd() * W, y: rnd() * 78, p: rnd() * 6, big: rnd() > 0.8 }));
  const tufts = Array.from({ length: 40 }, () => ({ x: Math.floor(rnd() * W), h: 1 + Math.floor(rnd() * 3) }));
  const specks = Array.from({ length: 50 }, () => ({ x: Math.floor(rnd() * W), y: GROUND + 3 + Math.floor(rnd() * (H - GROUND - 4)) }));

  // backup Sadie (her pixel face icon) for phones that can't do 3D
  const face2d = document.createElement("canvas");
  drawSprite(face2d);

  // ---------- scenery ----------
  function sky(t) {
    const g = ctx.createLinearGradient(0, 0, 0, GROUND * S);
    g.addColorStop(0, "#9c8cff"); g.addColorStop(0.65, "#ffb8d4"); g.addColorStop(1, "#ffd9c2");
    // painted well past the edges: when the camera zooms, it can see beyond the 240x180 frame
    ctx.fillStyle = g; ctx.fillRect(-W * S, -H * S, 3 * W * S, (GROUND + H) * S);
    stars.forEach((s) => {
      if (Math.sin(t * 2 + s.p) < -0.3) return;
      px(s.x, s.y, 1, 1, "#fff6c9");
      if (s.big) { px(s.x - 1, s.y, 1, 1, "#fff0a8"); px(s.x + 1, s.y, 1, 1, "#fff0a8"); px(s.x, s.y - 1, 1, 1, "#fff0a8"); px(s.x, s.y + 1, 1, 1, "#fff0a8"); }
    });
    for (let yy = -9; yy <= 9; yy++) for (let xx = -9; xx <= 9; xx++) {
      if (xx * xx + yy * yy > 81 || (xx - 4) ** 2 + (yy + 3) ** 2 <= 52) continue;
      px(39 + xx, 27 + yy, 1, 1, xx * xx + yy * yy > 64 ? "#ffe27a" : "#fff3b0");
    }
    px(-W, GROUND, 3 * W, 2 * H - GROUND, "#7ccf9a");
    px(-W, GROUND, 3 * W, 1, "#5fae7c");
    specks.forEach((s) => px(s.x, s.y, 1, 1, "#6cbf8a"));
    tufts.forEach((tf) => { px(tf.x, GROUND - tf.h, 1, tf.h, "#5fae7c"); if (tf.h > 2) px(tf.x + 1, GROUND - 2, 1, 2, "#5fae7c"); });
    px(STONE.x - 6, GROUND - 1, STONE.w + 12, 4, "#8a5a44");
    px(STONE.x - 3, GROUND - 2, STONE.w + 6, 1, "#a06d54");
    [[STONE.x + 9, "#ff8fb8"], [STONE.x + STONE.w - 12, "#ffe27a"], [STONE.x + 33, "#d68fd6"]].forEach(([fx, c]) => {
      px(fx, GROUND - 8, 1, 7, "#4f9a6a"); px(fx + 1, GROUND - 5, 2, 1, "#4f9a6a");
      px(fx - 1, GROUND - 10, 3, 1, c); px(fx, GROUND - 11, 1, 3, c); px(fx, GROUND - 10, 1, 1, "#fff3b0");
    });
  }

  function stone() {
    const { x, y, w, h } = STONE;
    const r = 21;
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
    [[12, 30], [60, 22], [25, 80], [52, 70], [16, 60], [66, 44]].forEach(([a, b]) => px(x + a, y + b, 1, 1, "#9c94b0"));
    [[64, 76], [65, 77], [65, 78], [66, 79], [66, 80], [65, 81], [66, 82]].forEach(([a, b]) => px(x + a, y + b, 1, 1, "#7d7592"));
    // writing
    const cx = (x + w / 2) * S, maxW = (w - 12) * S;
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    ctx.fillStyle = "#4b4458"; ctx.font = `16px ${FONT}`;
    ctx.fillText("R.I.P.", cx, (y + 14) * S);
    let size = 14, label = name;
    for (; size >= 8; size--) { ctx.font = `${size}px ${FONT}`; if (ctx.measureText(label).width <= maxW) break; }
    if (size < 8) { ctx.font = `8px ${FONT}`; while (label.length > 1 && ctx.measureText(label + "…").width > maxW) label = label.slice(0, -1); label += "…"; }
    ctx.fillStyle = "#2a1f33";
    ctx.fillText(label, cx, (y + 35) * S);
    ctx.fillStyle = "#4b4458"; ctx.font = `12px ${FONT}`;
    ctx.fillText(Number(steps || 0).toLocaleString(), cx, (y + 56) * S);
    ctx.font = `8px ${FONT}`;
    ctx.fillText("STEPS", cx, (y + 68) * S);
  }

  // a three-tier pixel poop, built up one plop at a time
  function poop(x, tiers, t) {
    const out = "#3b2414", fill = "#7a4a2a", hi = "#a06a42";
    const layers = [[13, 4], [9, 4], [5, 3]];
    let y = GROUND + 1;
    for (let i = 0; i < tiers; i++) {
      const [w, h] = layers[i];
      y -= h;
      const x0 = Math.round(x - w / 2);
      px(x0 - 1, y, w + 2, h, out);
      px(x0, y + 1, w, h - 1, fill);
      px(x0 + 1, y + 1, 2, 1, hi);
      if (i === 2) { px(x0 + 2, y - 2, 1, 2, out); px(x0 + 1, y - 1, 1, 1, out); }
    }
    if (tiers < 3) return;
    // stink lines
    for (let k = 0; k < 3; k++) {
      const sx = x - 5 + k * 5, ph = t * 3 + k * 2;
      for (let j = 0; j < 7; j++) {
        const yy = y - 4 - j * 2 - ((t * 10 + k * 4) % 4);
        ctx.globalAlpha = (1 - j / 7) * 0.9;
        px(sx + Math.round(Math.sin(ph + j * 0.9) * 1.5), yy, 1, 1, "#8fcf5a");
      }
    }
    ctx.globalAlpha = 1;
    // a fly doing laps
    const fx = x + Math.cos(t * 5) * 9, fy = y - 10 + Math.sin(t * 7) * 4;
    px(fx, fy, 1, 1, "#1a1a1a");
    if (Math.floor(t * 20) % 2) px(fx, fy - 1, 1, 1, "#e8f4ff");
  }

  function heart(cx, cy, size) {
    const n = HEART[0].length;
    HEART.forEach((row, y) => [...row].forEach((ch, x) => {
      if (!HEART_PAL[ch]) return;
      ctx.fillStyle = HEART_PAL[ch];
      ctx.fillRect(Math.round(cx + (x - n / 2) * size), Math.round(cy + (y - 3) * size), Math.ceil(size), Math.ceil(size));
    }));
  }

  // "YOU. GOT. LUGGED" slamming in one word at a time, stacked in the sky left of the stone
  function words(t) {
    const list = [["YOU.", "#fffaf3"], ["GOT.", "#fffaf3"], ["LUGGED", "#ff6f9f"]];
    ctx.font = `26px ${FONT}`; ctx.textBaseline = "middle"; ctx.textAlign = "center";
    const fade = t > T.zoom ? Math.max(0, 1 - (t - T.zoom) / 0.4) : 1;
    const cx = (STONE.x - 6) * S / 2;
    list.forEach(([wd, col], i) => {
      const since = t - T.words[i];
      if (since < 0 || fade <= 0) return;
      const pop = since < 0.15 ? 1.7 - (since / 0.15) * 0.7 : 1;
      const shake = i === 2 && since < 0.6 ? Math.round(Math.sin(since * 60) * 3) : 0;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(cx + shake, 92 + i * 46);
      ctx.scale(pop, pop);
      ctx.lineJoin = "round"; ctx.lineWidth = 7; ctx.strokeStyle = "#2a1f33";
      ctx.strokeText(wd, 0, 0);
      ctx.fillStyle = col;
      ctx.fillText(wd, 0, 0);
      ctx.restore();
    });
  }

  // ---------- Sadie ----------
  let actor = null, rearOff = 26;
  function drawSadie(pose, cx, gy) {
    if (actor) {
      const r = actor.render(pose);
      const dx = Math.round(cx - r.foot[0]), dy = Math.round(gy - r.foot[1]);
      ctx.drawImage(actor.canvas, dx * S, dy * S, actor.w * S, actor.h * S);
      return { rear: [dx + r.rear[0], dy + r.rear[1]], head: [dx + r.head[0], dy + r.head[1]] };
    }
    // backup: her pixel face, bobbing along
    const bob = pose.walk ? Math.abs(Math.sin(pose.t * 9)) * 2 : 0;
    const sz = 32, x = Math.round(cx - sz / 2), y = Math.round(gy - sz - bob);
    ctx.drawImage(face2d, x * S, y * S, sz * S, sz * S);
    return { rear: [cx + (pose.face < 0 ? 8 : -8), gy - 6], head: [cx, gy - sz / 2] };
  }

  // ---------- timeline ----------
  const ease = (u) => u * u * (3 - 2 * u);
  const clamp01 = (u) => Math.max(0, Math.min(1, u));
  let tune = null, t0 = 0, last = 0, raf = 0, falling = [], tiers = 0, pileX = 0, zs = [], zTimer = 0, focus = null, did = {}, finished = false;

  function reset() {
    tune?.stop(); tune = funeralMarch();
    t0 = last = performance.now();
    falling = []; tiers = 0; zs = []; zTimer = 0; focus = null; did = {}; finished = false;
  }
  const once = (k, f) => { if (!did[k]) { did[k] = 1; f(); } };

  function frame(now) {
    if (!canvas.isConnected) { stopAll(); return; } // modal closed
    const t = (now - t0) / 1000;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const STAND_CX = STONE.x - 1 - rearOff; // so her back end is right over the mound

    // where Sadie is and what she's doing
    let cx = STAND_CX, gy = GROUND + 1;
    const pose = { t, face: 1 };
    if (t < T.walkIn) cx = -40;
    else if (t < T.arrive) { cx = -40 + ((t - T.walkIn) / (T.arrive - T.walkIn)) * (STAND_CX + 40); pose.walk = true; }
    else if (t < T.turnBack) {
      pose.face = 1 - 2 * ease(clamp01((t - T.turn) / 0.35));
      if (t >= T.squat && t < T.stand) {
        pose.squat = ease(clamp01((t - T.squat) / 0.25)); pose.tailUp = true;
        pose.shiver = Math.floor(t * 10) % 2 ? 1 : -1; pose.eyes = 0.35;
      } else if (t >= T.stand) pose.eyes = 0.35;
    } else if (t < T.jump) {
      pose.face = -1 + 2 * ease(clamp01((t - T.turnBack) / 0.35));
      if (t >= T.crouch) pose.crouch = ease(clamp01((t - T.crouch) / 0.2));
    } else if (t < T.land) {
      const u = (t - T.jump) / (T.land - T.jump);
      cx = STAND_CX + (TOP_X - STAND_CX) * u;
      gy = GROUND + 1 + (STONE.y + 1 - (GROUND + 1)) * u - Math.sin(Math.PI * u) * 34;
      pose.air = true;
      once("boing", boing);
    } else {
      cx = TOP_X; gy = STONE.y + 1;
      if (t < T.sleep) { pose.face = 1 - 0.7 * ease(clamp01((t - T.faceYou) / 0.3)); pose.crouch = t < T.land + 0.12 ? 1 : 0; }
      else { pose.face = 0.3; pose.sleep = true; pose.eyes = t >= T.wake ? 1 : 0.1; }
    }

    // zoom: scale the whole scene in on her face at the end
    const zu = ease(clamp01((t - T.zoom) / (T.zoomEnd - T.zoom)));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (zu > 0 && focus) {
      const zoom = 1 + 1.6 * zu;
      const tx = focus[0] + (W / 2 - focus[0]) * zu, ty = focus[1] + (H / 2 + 8 - focus[1]) * zu;
      ctx.setTransform(zoom, 0, 0, zoom, (tx - focus[0] * zoom) * S, (ty - focus[1] * zoom) * S);
    }

    sky(t);
    stone();
    if (tiers) poop(pileX, tiers, t);
    const at = drawSadie(pose, cx, gy);
    if (t >= T.zoom - 0.05 && !focus) focus = at.head.slice();

    // poops: dropped from her back end, landing on the mound
    T.poops.forEach((pt, i) => {
      if (t >= pt && !did["drop" + i]) {
        did["drop" + i] = 1;
        if (!falling.length && !tiers) pileX = Math.min(STONE.x - 1, at.rear[0]);
        falling.push({ x: pileX, y: at.rear[1], vy: 0 });
      }
    });
    falling = falling.filter((p) => {
      p.vy += 320 * dt; p.y += p.vy * dt;
      if (p.y >= GROUND - 2 - tiers * 4) { tiers = Math.min(3, tiers + 1); plop(); return false; }
      px(p.x - 1, p.y - 1, 3, 3, "#3b2414"); px(p.x, p.y, 1, 1, "#7a4a2a");
      return true;
    });

    // Zzz while she naps
    if (t >= T.sleep + 0.3 && t < T.wake) {
      zTimer -= dt;
      if (zTimer <= 0) { zTimer = 0.75; zs.push({ x: at.head[0] + 6, y: at.head[1] - 10, age: 0 }); }
    }
    zs = zs.filter((z) => {
      z.age += dt; z.x += 8 * dt; z.y -= 12 * dt;
      if (z.age > 1.8 || t >= T.wake) return false;
      ctx.globalAlpha = Math.min(1, 2 - z.age);
      ctx.font = `${10 + Math.round(z.age * 4)}px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = "#fffaf3"; ctx.fillText("z", z.x * S + 1, z.y * S + 1);
      ctx.fillStyle = "#8f7bd8"; ctx.fillText("z", z.x * S, z.y * S);
      ctx.globalAlpha = 1;
      return true;
    });

    // screen-space bits: the words and the heart
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    T.words.forEach((wt, i) => { if (t >= wt) once("w" + i, thud); });
    words(t);
    if (t >= T.heart) {
      once("heart", () => { ding(); setTimeout(meow, 250); });
      const since = t - T.heart;
      const grow = since < 0.25 ? (since / 0.25) * 1.2 : 1 + Math.sin(since * 7) * 0.08;
      heart(W * S / 2 + 118, H * S / 2 - 70, 9 * grow);
      [[-150, -40, 1.2], [140, 40, 1.6]].forEach(([ox, oy, ph]) => {
        const s2 = since - ph * 0.3;
        if (s2 > 0) heart(W * S / 2 + ox, H * S / 2 + oy - s2 * 14, 4 * Math.min(1, s2 * 4));
      });
    }
    if (t >= T.end && !finished) { finished = true; onDone?.(); }

    raf = requestAnimationFrame(frame);
  }

  function stopAll() { cancelAnimationFrame(raf); raf = 0; tune?.stop(); actor?.dispose(); actor = null; }

  let started = false;
  const go = () => {
    if (started) return; started = true;
    if (actor) { // how far her back end sits behind her paws when she squats facing left
      const r = actor.render({ face: -1, squat: 1, tailUp: true });
      rearOff = Math.round(r.rear[0] - r.foot[0]);
    }
    reset(); raf = requestAnimationFrame(frame);
  };
  // wait for the pixel font (so the name isn't in a fallback font) and the 3D Sadie, but not forever
  const font = document.fonts?.load ? document.fonts.load(`16px ${FONT}`).catch(() => {}) : Promise.resolve();
  const model = import("./sadie3d.js").then((m) => { actor = m.createSadieActor(128, 88, 26); }).catch((err) => console.warn("3D Sadie unavailable, using her face icon", err));
  Promise.all([font, model]).then(go);
  setTimeout(go, 2500);

  return {
    replay() { reset(); if (!raf) raf = requestAnimationFrame(frame); },
    stop: stopAll,
  };
}
