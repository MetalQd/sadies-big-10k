// Sadie's Snack Attack — catch the fish treats, dodge the cucumbers (every cat's nemesis).
import { SADIE_FACE, SADIE_PALETTE } from "./sprite.js";
import { ding, chomp, eek, meow, music, gameOverJingle } from "./sound.js";
export { ding };

const W = 120, H = 180;
const ART = {
  fish: { map: [".FF...F", "FFFF.FF", "FEFFFFF", "FFFF.FF", ".FF...F"], pal: { F: "#7fc8f0", E: "#1d120a" } },
  gold: { map: [".GG...G", "GGGG.GG", "GEGGGGG", "GGGG.GG", ".GG...G"], pal: { G: "#ffd84a", E: "#1d120a" } },
  cuke: { map: [".CC.", "CCdC", "CCCC", "CdCC", "CCCC", "CCdC", "CCCC", "CdCC", ".CC."], pal: { C: "#5bbf5b", d: "#2f7a33" } },
  heart: { map: [".PP.PP.", "PPPPPPP", "PPPPPPP", ".PPPPP.", "..PPP..", "...P..."], pal: { P: "#ff6f9f" } },
  bell: { map: ["....KK....", "....KK....", "..GGGGGG..", ".GWWGGGGG.", "GWGGGGGGGD", "GGGGGGGGDD", "DDDDDDDDDD", "BBBBBBBBBB", "BBBBBBBBBB"],
    pal: { K: "#c9a43a", G: "#f2c94c", W: "#fff4b0", D: "#b8862b", B: "#7a5240" } },
  bellDown: { map: ["..........", "....KK....", "..GGGGGG..", ".GWWGGGGG.", "GWGGGGGGGD", "GGGGGGGGDD", "DDDDDDDDDD", "BBBBBBBBBB", "BBBBBBBBBB"],
    pal: { K: "#c9a43a", G: "#f2c94c", W: "#fff4b0", D: "#b8862b", B: "#7a5240" } },
  paw: { map: [".D.D.", "DDDDD", "DDDDD", ".DDD.", ".DDD.", ".DDD."], pal: { D: "#2a1810" } },
  heartEmpty: { map: [".PP.PP.", "P..P..P", "P.....P", ".P...P.", "..P.P..", "...P..."], pal: { P: "#c98aa8" } },
};

function blit(ctx, { map, pal }, x, y) {
  x = Math.round(x); y = Math.round(y);
  map.forEach((row, j) => [...row].forEach((ch, i) => {
    if (pal[ch]) { ctx.fillStyle = pal[ch]; ctx.fillRect(x + i, y + j, 1, 1); }
  }));
}
// Sadie's eyes follow the way she's moving. Rows 8-9 hold the pupils (P) + shine (W);
// each eye is 4 pixels wide, at columns 2-5 and 10-13.
const EYES = {
  center: ["EWPE", "EEPE"],
  left: ["WPEE", "EPEE"],
  right: ["EWEP", "EEEP"],
};
function faceWith(look, { mouth = false, scared = false } = {}) {
  const map = SADIE_FACE.map((row, y) => {
    let r = row;
    if (y === 8 || y === 9) {
      const e = scared ? "EEEE" : EYES[look][y - 8];
      r = r.slice(0, 2) + e + r.slice(6, 10) + e + r.slice(14);
    }
    if (mouth && y === 12) r = r.slice(0, 6) + "DMMD" + r.slice(10); // open mouth: nom!
    return r;
  });
  return { map, pal: { ...SADIE_PALETTE, M: "#ff7f9f" } };
}
const FACES = {};
for (const look of ["center", "left", "right"]) {
  FACES[look] = faceWith(look);
  FACES[look + "-nom"] = faceWith(look, { mouth: true });
}
const SADIE_SCARED = faceWith("center", { scared: true, mouth: true }); // tiny pupils + open mouth = startled

export function createGame(canvas, { best = 0, onOver } = {}) {
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  let s; // game state
  let raf = 0, last = 0, mode = "title", keys = {};

  function reset() {
    s = { x: W / 2 - 8, items: [], score: 0, lives: 3, t: 0, spawn: 0.6, scared: 0, pops: [], best,
      look: "center", lookT: 0, nom: 0, bites: 0, nextMeow: 3 + Math.floor(Math.random() * 3) };
  }
  reset();

  function spawnItem() {
    const r = Math.random();
    const diff = Math.min(1, s.score / 60);
    const kind = r < 0.22 + diff * 0.18 ? "cuke" : r > 0.95 ? "gold" : "fish";
    const art = ART[kind];
    s.items.push({ kind, x: 4 + Math.random() * (W - 12), y: -10, w: art.map[0].length, h: art.map.length,
      vy: 28 + diff * 45 + Math.random() * 14, wob: Math.random() * 6 });
  }

  function update(dt) {
    s.t += dt;
    const speed = 95;
    if (keys.left) s.x -= speed * dt;
    if (keys.right) s.x += speed * dt;
    if (s.target != null) s.x += (s.target - 8 - s.x) * Math.min(1, dt * 14);
    s.x = Math.max(0, Math.min(W - 16, s.x));
    const vx = (s.x - (s.prevX ?? s.x)) / Math.max(dt, 0.001);
    s.prevX = s.x;
    if (vx < -12) { s.look = "left"; s.lookT = 0.5; }
    else if (vx > 12) { s.look = "right"; s.lookT = 0.5; }
    else if ((s.lookT -= dt) <= 0) s.look = "center";
    s.scared = Math.max(0, s.scared - dt);
    s.nom = Math.max(0, s.nom - dt);
    music.tempo = 150 + Math.min(40, s.score * 0.6); // speeds up as it gets harder

    s.spawn -= dt;
    if (s.spawn <= 0) { spawnItem(); s.spawn = Math.max(0.32, 0.9 - s.score / 120) * (0.7 + Math.random() * 0.6); }

    const catY = H - 30;
    for (let i = s.items.length - 1; i >= 0; i--) {
      const it = s.items[i];
      it.y += it.vy * dt;
      it.x += Math.sin(s.t * 3 + it.wob) * 6 * dt;
      const hit = it.y + it.h > catY + 4 && it.y < catY + 12 && it.x + it.w > s.x + 2 && it.x < s.x + 14;
      if (hit) {
        s.items.splice(i, 1);
        if (it.kind === "cuke") {
          s.lives--; s.scared = 0.8; eek();
          s.pops.push({ x: it.x, y: catY - 6, txt: "EEK!", c: "#2f7a33", life: 0.8 });
          navigator.vibrate?.(80);
          if (s.lives <= 0) return over();
        } else {
          const pts = it.kind === "gold" ? 5 : 1;
          s.score += pts;
          s.nom = 0.18;
          chomp(it.kind === "gold");
          if (++s.bites >= s.nextMeow) {
            s.bites = 0; s.nextMeow = 3 + Math.floor(Math.random() * 3);
            setTimeout(meow, 220);
            s.pops.push({ x: s.x + 2, y: catY - 16, txt: "MROWW", c: "#8f7bd8", life: 1.2 });
          }
          s.pops.push({ x: it.x, y: catY - 6, txt: `+${pts}`, c: it.kind === "gold" ? "#d9a400" : "#ff6f9f", life: 0.7 });
        }
      } else if (it.y > H) s.items.splice(i, 1);
    }
    s.pops.forEach((p) => { p.life -= dt; p.y -= 18 * dt; });
    s.pops = s.pops.filter((p) => p.life > 0);
  }

  function drawBg() {
    for (let y = 0; y < H; y += 12) { ctx.fillStyle = (y / 12) % 2 ? "#ffe9f1" : "#fff3f7"; ctx.fillRect(0, y, W, 12); }
    ctx.fillStyle = "#e8b48f"; ctx.fillRect(0, H - 14, W, 14);
    ctx.fillStyle = "#d69b74";
    for (let x = 0; x < W; x += 20) ctx.fillRect(x, H - 14, 1, 14);
    ctx.fillRect(0, H - 14, W, 1);
  }

  function text(str, x, y, color = "#4a2c1d", size = 8, align = "center") {
    ctx.font = `${size}px "Press Start 2P", monospace`;
    ctx.textAlign = align; ctx.textBaseline = "top";
    ctx.fillStyle = "#fff"; ctx.fillText(str, x + 1, y + 1);
    ctx.fillStyle = color; ctx.fillText(str, x, y);
  }

  function draw() {
    drawBg();
    s.items.forEach((it) => blit(ctx, ART[it.kind], it.x, it.y));
    const bob = mode === "play" ? Math.abs(Math.sin(s.t * 10)) * (keys.left || keys.right ? 1.5 : 0) : 0;
    const shake = s.scared ? Math.sin(s.t * 60) * 1.5 : 0;
    const catY = H - 30 - bob - (s.scared ? 4 : 0);
    // chonky body
    ctx.fillStyle = "#2a1810"; ctx.fillRect(Math.round(s.x + 1 + shake), Math.round(catY + 13), 14, 4);
    blit(ctx, s.scared ? SADIE_SCARED : FACES[s.look + (s.nom ? "-nom" : "")], s.x + shake, catY);
    if (mode !== "play") {
      const bx = Math.min(W - 12, s.x + 19), by = H - 23;
      const hit = mode === "ding" && s.dingT > 0.28 && s.dingT < 0.5;
      const shake = mode === "ding" && s.dingT > 0.28 ? Math.sin(s.dingT * 80) * Math.max(0, 1 - (s.dingT - 0.28) * 2) : 0;
      blit(ctx, hit ? ART.bellDown : ART.bell, bx + shake, by);
      if (mode === "ding") {
        // Sadie's paw winds up, then SLAPS the bell
        const k = s.dingT < 0.28 ? -Math.sin((s.dingT / 0.28) * Math.PI / 2) * 10 : s.dingT < 0.5 ? 0 : -Math.min(10, (s.dingT - 0.5) * 30);
        blit(ctx, ART.paw, bx + 2.5, by - 6 + k);
        if (s.dingT > 0.28) {
          const a = Math.min(1, (s.dingT - 0.28) * 4);
          text("DING!", bx + 4, by - 22 - a * 6, "#d9a400", 8);
          ctx.fillStyle = "#ffd84a";
          [[-6, -6], [12, -6], [-8, 2], [14, 2]].forEach(([dx, dy]) => ctx.fillRect(Math.round(bx + 4 + dx * a), Math.round(by + dy * a), 2, 2));
        }
      } else if (Math.floor(s.t * 2) % 2) {
        text("▼", bx + 5, by - 12, "#ff6f9f", 8);
      }
    }
    for (let i = 0; i < 3; i++) blit(ctx, i < s.lives ? ART.heart : ART.heartEmpty, 3 + i * 9, 4);
    text(String(s.score), W - 4, 4, "#4a2c1d", 8, "right");
    s.pops.forEach((p) => text(p.txt, p.x + 4, p.y, p.c, 8));

    if (mode === "title") {
      ctx.fillStyle = "rgba(255,240,246,.82)"; ctx.fillRect(0, 40, W, 92);
      text("SNACK", W / 2, 48, "#ff6f9f", 10);
      text("ATTACK!", W / 2, 62, "#ff6f9f", 10);
      blit(ctx, ART.fish, 22, 82); text("+1", 32, 82, "#4a2c1d", 8, "left");
      blit(ctx, ART.gold, 62, 82); text("+5", 72, 82, "#d9a400", 8, "left");
      blit(ctx, ART.cuke, 38, 94); text("= EEK", 46, 97, "#2f7a33", 8, "left");
      text("HIT THE BELL!", W / 2, 116, "#4a2c1d", 8);
    } else if (mode === "over") {
      ctx.fillStyle = "rgba(255,240,246,.88)"; ctx.fillRect(0, 44, W, 84);
      text("GAME OVER", W / 2, 52, "#ff6f9f", 8);
      text(`SCORE ${s.score}`, W / 2, 70, "#4a2c1d", 8);
      text(`BEST ${s.best}`, W / 2, 84, "#4a2c1d", 8);
      if (s.newBest) text("NEW BEST!", W / 2, 98, "#d9a400", 8);
      text("BELL = RETRY", W / 2, 112, "#4a2c1d", 8);
    }
  }

  function over() {
    mode = "over";
    music.stop();
    gameOverJingle();
    s.newBest = s.score > s.best;
    s.best = best = Math.max(best, s.score);
    onOver?.(s.score);
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    if (mode === "play") update(dt);
    else {
      s.t += dt;
      if (mode === "ding") {
        s.dingT += dt;
        if (!s.rang && s.dingT > 0.28) { s.rang = true; ding(); navigator.vibrate?.(30); }
        if (s.dingT > 1.0) { mode = "play"; music.tempo = 150; music.start(); }
      }
    }
    draw();
    raf = requestAnimationFrame(frame);
  }

  // input
  function toGameX(e) { const r = canvas.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * W; }
  function ringBell() {
    if (mode === "ding") return;
    const keepBest = s.best;
    reset(); s.best = keepBest;
    mode = "ding"; s.dingT = 0; s.rang = false;
  }
  function onDown(e) {
    if (mode === "title" || mode === "over") return ringBell();
    if (mode !== "play") return;
    s.target = toGameX(e);
    canvas.setPointerCapture?.(e.pointerId);
  }
  function onMove(e) { if (mode === "play" && (e.buttons || e.pointerType === "touch")) s.target = toGameX(e); }
  function onUp() { if (s) s.target = null; }
  function onKey(e) {
    const down = e.type === "keydown";
    if (["ArrowLeft", "a", "A"].includes(e.key)) { keys.left = down; e.preventDefault(); }
    if (["ArrowRight", "d", "D"].includes(e.key)) { keys.right = down; e.preventDefault(); }
    if (down && (e.key === " " || e.key === "Enter") && (mode === "title" || mode === "over")) { ringBell(); e.preventDefault(); }
  }
  function onVis() {
    if (document.hidden) music.stop();
    else if (mode === "play") music.start();
  }
  document.addEventListener("visibilitychange", onVis);
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKey);

  raf = requestAnimationFrame(frame);
  return {
    stop() {
      cancelAnimationFrame(raf);
      music.stop();
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
    },
    setBest(b) { best = Math.max(best, b); if (s) s.best = best; },
  };
}
