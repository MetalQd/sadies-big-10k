// Sadie in 3D — a voxel Burmese cat rendered at low resolution and scaled up
// with nearest-neighbour filtering, so it looks like chunky pixel art.
import * as THREE from "three";

const C = {
  body: 0x5b3726, face: 0x3a2419, muzzle: 0x4a2e20, belly: 0x6a4330, paw: 0x3a2419,
  eye: 0xd4dc6a, pupil: 0x140c07, shine: 0xffffff, blush: 0xff9fbf, nose: 0x8a5a55,
  innerEar: 0xd98a9c, collar: 0xff8fb8, bell: 0xffd0e2,
  whisker: 0xf6efe8, outline: 0x1a0d07, cushion: 0xffb3cf, cushion2: 0xffd6e6,
};

// ---------- pixel sprite textures (hearts, stars, Zzz) ----------
const SPRITES = {
  heart: [".PP.PP.", "PWPPPPP", "PPPPPPP", ".PPPPP.", "..PPP..", "...P..."],
  star: ["...Y...", "..YYY..", "YYYYYYY", ".YYYYY.", ".YY.YY.", "Y.....Y"],
  z: ["ZZZZZ", "...Z.", "..Z..", ".Z...", "ZZZZZ"],
  paw: [".B.B.", "B.B.B", ".....", ".BBB.", "BBBBB", ".BBB."],
  fish: [".FF...F", "FFFF.FF", "FEFFFFF", "FFFF.FF", ".FF...F"],
};
const SPRITE_COLORS = { P: "#ff6f9f", W: "#ffd3e2", Y: "#ffd84a", Z: "#8f7bd8", B: "#c98aa8", F: "#7fc8f0", E: "#1d120a" };
const texCache = {};
function spriteTexture(name) {
  if (texCache[name]) return texCache[name];
  const map = SPRITES[name];
  const c = document.createElement("canvas");
  c.width = map[0].length; c.height = map.length;
  const ctx = c.getContext("2d");
  map.forEach((row, y) => [...row].forEach((ch, x) => {
    if (SPRITE_COLORS[ch]) { ctx.fillStyle = SPRITE_COLORS[ch]; ctx.fillRect(x, y, 1, 1); }
  }));
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return (texCache[name] = t);
}

function gradientMap() {
  const t = new THREE.DataTexture(new Uint8Array([110, 190, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

// ---------- build the cat ----------
function makeCat() {
  const grad = gradientMap();
  const mats = new Map();
  const toon = (c) => { if (!mats.has(c)) mats.set(c, new THREE.MeshToonMaterial({ color: c, gradientMap: grad })); return mats.get(c); };
  const flat = (c) => { const k = "f" + c; if (!mats.has(k)) mats.set(k, new THREE.MeshBasicMaterial({ color: c })); return mats.get(k); };
  const outlineMat = new THREE.MeshBasicMaterial({ color: C.outline, side: THREE.BackSide });
  const T = 0.06;

  function box(parent, [w, h, d], color, [x, y, z], { outline = true, basic = false } = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Mesh(g, basic ? flat(color) : toon(color));
    m.position.set(x, y, z);
    if (outline) {
      const o = new THREE.Mesh(g, outlineMat);
      o.scale.set((w + T) / w, (h + T) / h, (d + T) / d);
      m.add(o);
    }
    parent.add(m);
    return m;
  }

  const root = new THREE.Group();
  const torso = new THREE.Group();
  root.add(torso);

  box(torso, [0.95, 0.8, 1.5], C.body, [0, 0.95, 0]);
  box(torso, [0.8, 0.2, 1.2], C.belly, [0, 0.6, 0.05], { outline: false });
  // pink collar + bell
  box(torso, [0.9, 0.14, 0.22], C.collar, [0, 1.13, 0.78], { outline: false });
  box(torso, [0.18, 0.18, 0.14], C.bell, [0, 0.98, 0.9]);

  // head
  const head = new THREE.Group();
  head.position.set(0, 1.62, 0.8);
  torso.add(head);
  box(head, [1.0, 0.9, 0.85], C.face, [0, 0, 0]);
  box(head, [0.46, 0.26, 0.14], C.muzzle, [0, -0.22, 0.46], { outline: false });
  box(head, [0.14, 0.09, 0.05], C.nose, [0, -0.13, 0.54], { outline: false, basic: true });

  const eyes = [-1, 1].map((s) => {
    const g = new THREE.Group();
    g.position.set(0.24 * s, 0.06, 0.43);
    head.add(g);
    box(g, [0.26, 0.26, 0.04], C.eye, [0, 0, 0], { outline: false, basic: true });
    box(g, [0.08, 0.22, 0.02], C.pupil, [0, 0, 0.025], { outline: false, basic: true });
    box(g, [0.07, 0.07, 0.02], C.shine, [0.06 * s, 0.07, 0.04], { outline: false, basic: true });
    return g;
  });
  [-1, 1].forEach((s) => {
    box(head, [0.16, 0.07, 0.02], C.blush, [0.37 * s, -0.19, 0.43], { outline: false, basic: true });
    [0.03, -0.05].forEach((dy, i) => {
      const w = box(head, [0.34, 0.015, 0.015], C.whisker, [0.42 * s, -0.2 + dy, 0.44], { outline: false, basic: true });
      w.rotation.z = (i ? -0.12 : 0.12) * s;
    });
  });

  // ears (4-sided cones = pyramids, very pixel)
  const ears = [-1, 1].map((s) => {
    const ear = new THREE.Group();
    ear.position.set(0.32 * s, 0.55, -0.02);
    ear.rotation.z = -0.22 * s;
    head.add(ear);
    const g = new THREE.ConeGeometry(0.24, 0.44, 4);
    const m = new THREE.Mesh(g, toon(C.face));
    m.rotation.y = Math.PI / 4;
    const o = new THREE.Mesh(g, outlineMat); o.scale.setScalar(1.15); m.add(o);
    ear.add(m);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.28, 4), flat(C.innerEar));
    inner.rotation.y = Math.PI / 4;
    inner.position.set(0, -0.05, 0.1);
    ear.add(inner);
    return ear;
  });

  // legs
  const legPos = [[-0.28, 0.5], [0.28, 0.5], [-0.28, -0.5], [0.28, -0.5]];
  const legs = legPos.map(([x, z]) => {
    const p = new THREE.Group();
    p.position.set(x, 0.62, z);
    root.add(p);
    box(p, [0.26, 0.6, 0.26], C.body, [0, -0.3, 0]);
    box(p, [0.3, 0.12, 0.32], C.paw, [0, -0.56, 0.03]);
    return p;
  });

  // tail: nested segments so it can curl
  const tailBase = new THREE.Group();
  tailBase.position.set(0, 1.2, -0.72);
  torso.add(tailBase);
  const tail = [];
  let parent = tailBase;
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Group();
    if (i > 0) seg.position.set(0, 0, -0.3);
    parent.add(seg);
    box(seg, [0.17, 0.17, 0.32], i === 4 ? C.face : C.body, [0, 0, -0.16]);
    tail.push(seg);
    parent = seg;
  }

  return { root, torso, head, eyes, ears, legs, tailBase, tail, toon, outlineMat, box };
}

// ---------- scene ----------
export function createSadie(canvas, opts = {}) {
  const mode = opts.mode || "companion";
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(mode === "intro" ? 40 : 30, 1, 0.1, 100);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xffc2d6, 1.7));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(3, 6, 5);
  scene.add(sun);

  const cat = makeCat();
  const holder = new THREE.Group();
  holder.add(cat.root);
  scene.add(holder);

  let baseYaw = 0;
  let worldSpeed = 0;
  const trees = [];
  let groundTex = null;

  if (mode === "intro") {
    scene.background = new THREE.Color(0xffe3ee);
    scene.fog = new THREE.Fog(0xffe3ee, 11, 28);
    const c = document.createElement("canvas"); c.width = c.height = 2;
    const g = c.getContext("2d");
    g.fillStyle = "#ffd1e1"; g.fillRect(0, 0, 2, 2);
    g.fillStyle = "#fff6f9"; g.fillRect(0, 0, 1, 1); g.fillRect(1, 1, 1, 1);
    groundTex = new THREE.CanvasTexture(c);
    groundTex.magFilter = groundTex.minFilter = THREE.NearestFilter;
    groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping;
    groundTex.repeat.set(20, 20);
    groundTex.colorSpace = THREE.SRGBColorSpace;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ map: groundTex }));
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);
    // sakura trees lining the path
    for (let i = 0; i < 16; i++) {
      const tr = new THREE.Group();
      const side = i % 2 ? 1 : -1;
      tr.position.set(side * (8.5 + (i * 37 % 10) / 4), 0, -18 + Math.floor(i / 2) * 4.2);
      cat.box(tr, [0.3, 1.3, 0.3], 0x8a5a3c, [0, 0.65, 0]);
      cat.box(tr, [1.5, 1.0, 1.5], 0xffa8c8, [0, 1.6, 0]);
      cat.box(tr, [0.9, 0.6, 0.9], 0xffc8dd, [0.1, 2.3, 0.05]);
      scene.add(tr);
      trees.push(tr);
    }
    camera.position.set(4.3, 1.9, 1.6);
  } else {
    // a comfy cushion to sit on
    const cush = new THREE.Group();
    cat.box(cush, [2.1, 0.26, 2.3], C.cushion, [0, 0.13, 0]);
    cat.box(cush, [1.7, 0.06, 1.9], C.cushion2, [0, 0.28, 0], { outline: false });
    scene.add(cush);
    holder.position.y = 0.3;
    baseYaw = 0.35;
    camera.position.set(2.4, 2.6, 4.8);
    camera.lookAt(0, 1.2, 0.1);
  }

  // ---------- particles ----------
  const particles = [];
  function spawn(kind, pos, vel, life = 1.4, size = 0.32) {
    const m = new THREE.SpriteMaterial({ map: spriteTexture(kind), transparent: true, depthWrite: false });
    const s = new THREE.Sprite(m);
    s.position.copy(pos);
    s.scale.setScalar(size);
    scene.add(s);
    particles.push({ s, vel, life, max: life });
  }
  function headWorld() { const v = new THREE.Vector3(); cat.head.getWorldPosition(v); return v; }
  function burst(n = 10, kinds = ["heart", "star"]) {
    const p = headWorld().add(new THREE.Vector3(0, 0.4, 0));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      spawn(kinds[i % kinds.length], p.clone(),
        new THREE.Vector3(Math.cos(a) * 1.5, 1.6 + Math.random() * 1.2, Math.sin(a) * 1.5), 1.3 + Math.random() * 0.5, 0.3);
    }
  }

  // decorative sky sprites for the intro
  if (mode === "intro") {
    for (let i = 0; i < 26; i++) {
      const kind = ["heart", "star", "paw", "fish"][i % 4];
      spawn(kind, new THREE.Vector3((Math.random() - 0.5) * 14, 2.5 + Math.random() * 4, -8 + Math.random() * 14),
        new THREE.Vector3(0, 0.15 + Math.random() * 0.2, 0), Infinity, 0.35 + Math.random() * 0.25);
    }
  }

  // ---------- animation state ----------
  let state = opts.state || "idle";
  let t = 0, celebrateT = -1, hopT = -1, nextBlink = 2, blinkT = -1, zTimer = 0;
  let lookX = 0, lookUntil = 0;
  const legPhase = [0, Math.PI, Math.PI, 0];

  function onPointer(e) {
    lookX = Math.max(-1, Math.min(1, (e.clientX / window.innerWidth) * 2 - 1));
    lookUntil = t + 2.5;
  }
  if (mode === "companion") window.addEventListener("pointermove", onPointer);

  function pose(dt) {
    t += dt;
    const { torso, head, eyes, legs, tail, tailBase, root } = cat;
    // reset
    root.position.y = 0;
    torso.position.y = 0; torso.rotation.x = 0;
    torso.scale.y = 1 + Math.sin(t * 2.2) * 0.015;
    legs.forEach((l) => { l.rotation.x = 0; l.position.y = 0.62; });
    head.rotation.set(Math.sin(t * 0.9) * 0.05, Math.sin(t * 0.6) * 0.25, Math.sin(t * 0.4) * 0.08);
    if (t < lookUntil) head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, lookX * 0.6 - baseYaw * 0.5, 0.8);
    tailBase.rotation.set(0.95, 0, 0);
    tail.forEach((s, i) => { s.rotation.x = 0.12; s.rotation.y = Math.sin(t * 2 - i * 0.6) * 0.28; });
    let eyeOpen = 1;

    // blink
    nextBlink -= dt;
    if (nextBlink <= 0) { blinkT = 0; nextBlink = 2 + Math.random() * 3; }
    if (blinkT >= 0) { blinkT += dt; eyeOpen = blinkT < 0.12 ? 0.1 : 1; if (blinkT > 0.12) blinkT = -1; }

    if (state === "walk") {
      const w = t * 9;
      legs.forEach((l, i) => { l.rotation.x = Math.sin(w + legPhase[i]) * 0.55; });
      torso.position.y = Math.abs(Math.sin(w)) * 0.05;
      head.rotation.x += Math.sin(w * 2) * 0.03;
      tailBase.rotation.x = 1.25;
    } else if (state === "sleep") {
      torso.position.y = -0.38;
      legs.forEach((l, i) => { l.position.y = 0.26; l.rotation.x = i < 2 ? -1.35 : 1.35; });
      head.rotation.set(0.28, 0.25, 0.1);
      tailBase.rotation.set(0.15, 0, 0);
      tail.forEach((s) => { s.rotation.x = 0; s.rotation.y = 0.5; });
      eyeOpen = 0.1;
      zTimer -= dt;
      if (zTimer <= 0) { zTimer = 1.3; spawn("z", headWorld().add(new THREE.Vector3(0.3, 0.6, 0)), new THREE.Vector3(0.25, 0.5, 0), 2.2, 0.28); }
    }

    let spin = 0;
    if (celebrateT >= 0) {
      celebrateT += dt;
      root.position.y = Math.abs(Math.sin(celebrateT * 5.5)) * 0.75;
      if (celebrateT < 1.15) spin = (celebrateT / 1.15) * Math.PI * 2;
      legs.forEach((l, i) => { l.rotation.x = (i < 2 ? -0.5 : 0.5) * Math.abs(Math.sin(celebrateT * 5.5)); });
      eyeOpen = 0.35;
      if (Math.floor(celebrateT / 0.35) !== Math.floor((celebrateT - dt) / 0.35)) burst(4, ["star", "heart"]);
      if (celebrateT > 2.3) celebrateT = -1;
    }
    if (hopT >= 0) {
      hopT += dt;
      root.position.y += Math.sin(Math.min(hopT / 0.45, 1) * Math.PI) * 0.3;
      eyeOpen = Math.min(eyeOpen, 0.35);
      if (hopT > 0.45) hopT = -1;
    }
    eyes.forEach((e) => { e.scale.y = eyeOpen; });
    root.rotation.y = baseYaw + spin;
  }

  // ---------- intro choreography ----------
  const camKeys = [
    { t: 0, p: [4.3, 1.9, 1.6], l: [0, 1.0, 0.3] },
    { t: 2.6, p: [3.0, 1.4, 4.4], l: [0, 1.1, 0.4] },
    { t: 5.0, p: [0.7, 1.7, 6.0], l: [0, 0.55, 0.4] },
  ];
  const INTRO_WALK = 5.0;
  let introFinale = false;
  const smooth = (x) => x * x * (3 - 2 * x);
  function introUpdate(dt) {
    const it = t;
    if (it < INTRO_WALK) {
      state = "walk"; worldSpeed = 2.2;
      opts.onProgress?.(Math.min(1, smooth(it / INTRO_WALK)));
    } else {
      worldSpeed = Math.max(0, worldSpeed - dt * 6);
      if (!introFinale) {
        introFinale = true; state = "idle"; celebrateT = 0; burst(18);
        opts.onProgress?.(1);
        opts.onFinale?.();
      }
    }
    // camera path
    let k = camKeys.length - 1;
    for (let i = 0; i < camKeys.length - 1; i++) if (it < camKeys[i + 1].t) { k = i; break; }
    const a = camKeys[k], b = camKeys[Math.min(k + 1, camKeys.length - 1)];
    const f = b === a ? 1 : smooth(Math.min(1, (it - a.t) / (b.t - a.t)));
    const P = a.p.map((v, i) => v + (b.p[i] - v) * f);
    const L = a.l.map((v, i) => v + (b.l[i] - v) * f);
    if (it > INTRO_WALK) { const o = Math.sin((it - INTRO_WALK) * 0.4) * 0.8; P[0] += o; }
    // portrait phones: back the camera off so Sadie fits
    if (camera.aspect < 1) { const zoom = Math.min(1.8, 0.66 / camera.aspect); for (let i = 0; i < 3; i++) P[i] = L[i] + (P[i] - L[i]) * zoom; }
    camera.position.set(...P);
    camera.lookAt(...L);
    // treadmill world
    if (groundTex) groundTex.offset.y += (worldSpeed * dt) / 2;
    trees.forEach((tr) => { tr.position.z -= worldSpeed * dt; if (tr.position.z < -18) tr.position.z += 33.6; });
  }

  // ---------- loop ----------
  const pixelSize = opts.pixelSize || 3;
  function resize() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(Math.max(1, Math.round(w / pixelSize)), Math.max(1, Math.round(h / pixelSize)), false);
    camera.aspect = w / h;
    if (mode === "intro") camera.fov = camera.aspect < 1 ? 48 : 40;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  let raf = 0, last = performance.now(), running = true;
  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (mode === "intro") introUpdate(dt);
    pose(dt);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      p.s.position.addScaledVector(p.vel, dt);
      if (p.max === Infinity) {
        if (p.s.position.y > 7.5) p.s.position.y = 2.2;
        p.s.position.z -= worldSpeed * dt * 0.3;
        if (p.s.position.z < -10) p.s.position.z += 18;
        continue;
      }
      p.vel.y -= dt * 1.2;
      p.s.material.opacity = Math.min(1, p.life / (p.max * 0.5));
      if (p.life <= 0) { scene.remove(p.s); p.s.material.dispose(); particles.splice(i, 1); }
    }
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  return {
    setState(s) { state = s; },
    get state() { return state; },
    celebrate() { celebrateT = 0; burst(16); },
    pet() { hopT = 0; burst(6, ["heart"]); },
    walkFor(sec = 2) {
      const prev = state === "walk" ? "idle" : state;
      state = "walk";
      clearTimeout(this._wt);
      this._wt = setTimeout(() => { state = prev; }, sec * 1000);
    },
    dispose() {
      running = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointermove", onPointer);
      renderer.dispose();
    },
  };
}

// ---------- an "actor" Sadie for 2D scenes (the grave) ----------
/**
 * The same 3D Sadie, rendered into a small offscreen canvas on demand so a 2D scene can
 * paste her in. Side-on (turned a little towards you so you still see her face).
 * @param {number} w @param {number} h  canvas size in pixels (one pixel = one art pixel)
 * @param {number} ppu  pixels per world unit
 */
export function createSadieActor(w = 96, h = 64, ppu = 19) {
  const canvas = document.createElement("canvas");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: "low-power", preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xffc2d6, 1.7));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(3, 6, 5);
  scene.add(sun);
  const hw = w / 2 / ppu, hh = h / 2 / ppu;
  const camera = new THREE.OrthographicCamera(-hw, hw, hh, -hh, 0.1, 50);
  camera.position.set(0, 3.2, 9);
  camera.lookAt(0, 1.3, 0);
  // shift the view so her feet sit near the bottom edge
  camera.position.add(new THREE.Vector3(0, 0.15, 0)); camera.updateMatrixWorld();
  const cat = makeCat();
  scene.add(cat.root);
  const legPhase = [0, Math.PI, Math.PI, 0];
  const v = new THREE.Vector3();
  const toPx = (obj, local = [0, 0, 0]) => {
    v.set(...local); obj.localToWorld(v); v.project(camera);
    return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h];
  };
  const TURN = Math.PI / 2 - 0.45; // side-on, a little towards the viewer

  return {
    canvas, w, h,
    /**
     * @param {{ t?: number, walk?: boolean, face?: number, tailUp?: boolean, shiver?: number, eyes?: number,
     *   chinUp?: boolean, squat?: number, crouch?: number, air?: boolean, sleep?: boolean }} p
     *   face: 1 = facing right, -1 = facing left, 0 = facing you (in between = mid-turn)
     *   squat/crouch: 0..1. sleep: curled up (eyes > 0.5 = awake but still lying down)
     * @returns {{ foot: number[], rear: number[], head: number[] }} canvas-pixel positions
     */
    render({ t = 0, walk = false, face = 1, tailUp = false, shiver = 0, eyes = 1, chinUp = false, squat = 0, crouch = 0, air = false, sleep = false } = {}) {
      const { root, torso, head, eyes: eyeArr, legs, tail, tailBase } = cat;
      root.rotation.y = TURN * face;
      torso.position.y = 0; torso.rotation.set(0, 0, shiver * 0.04);
      legs.forEach((l) => { l.rotation.x = 0; l.position.y = 0.62; });
      head.rotation.set(chinUp ? -0.22 : Math.sin(t * 0.9) * 0.04, 0, 0);
      tailBase.rotation.set(0.95, 0, 0);
      tail.forEach((s, i) => { s.rotation.x = 0.12; s.rotation.y = Math.sin(t * 2 - i * 0.6) * 0.28; });
      if (walk) {
        const wv = t * 9;
        legs.forEach((l, i) => { l.rotation.x = Math.sin(wv + legPhase[i]) * 0.55; });
        torso.position.y = Math.abs(Math.sin(wv)) * 0.05;
        head.rotation.x += Math.sin(wv * 2) * 0.03;
        tailBase.rotation.x = 1.25;
      }
      if (tailUp) {
        tailBase.rotation.set(1.5, 0, 0);
        tail.forEach((s, i) => { s.rotation.x = i < 3 ? 0 : 0.15; s.rotation.y = shiver * 0.12 * (i % 2 ? 1 : -1); });
      }
      if (squat) { // back end down, front up
        torso.position.y = -0.2 * squat; torso.rotation.x = -0.35 * squat;
        legs.forEach((l, i) => { if (i >= 2) l.position.y = 0.62 - 0.12 * squat; });
      }
      if (crouch) { torso.position.y = -0.15 * crouch; legs.forEach((l) => { l.position.y = 0.62 - 0.1 * crouch; }); }
      if (air) { legs.forEach((l, i) => { l.rotation.x = i < 2 ? -0.7 : 0.7; }); tailBase.rotation.x = 0.6; }
      if (sleep) { // same curl-up as her nap on the Sadie tab
        torso.position.y = -0.38;
        legs.forEach((l, i) => { l.position.y = 0.26; l.rotation.x = i < 2 ? -1.35 : 1.35; });
        head.rotation.set(0.28, 0.25, 0.1);
        if (eyes > 0.5) head.rotation.set(-0.05, 0, 0.15); // awake: head up, little tilt
        tailBase.rotation.set(0.15, 0, 0);
        tail.forEach((s) => { s.rotation.x = 0; s.rotation.y = 0.5; });
      }
      eyeArr.forEach((e) => { e.scale.y = eyes; });
      renderer.render(scene, camera);
      return { foot: toPx(root), rear: toPx(tailBase, [0, -0.3, 0.05]), head: toPx(head, [0, 0, 0.3]) };
    },
    dispose() { renderer.dispose(); renderer.forceContextLoss?.(); },
  };
}
