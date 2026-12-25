import { CONFIG } from "./config.js";
import { createStore } from "./store.js";
import { drawSprite } from "./sprite.js";
import { drawIcon } from "./icons.js";
import * as R from "./rules.js";
import { createGame } from "./game.js";
import { graveIcon, playGrave } from "./grave.js";
import { ding, meow, isMuted, setMuted, unlockAudio, startIntroMusic } from "./sound.js";

// ───────────────────────── helpers ─────────────────────────
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n) => Math.round(n || 0).toLocaleString();
const money = (n) => `${CONFIG.currency}${fmt(n)}`;
const params = new URLSearchParams(location.search);
const GOAL = CONFIG.goal;

// Preview the app at another moment: ?now=2027-01-06T10:00 — local testing only,
// so nobody can time-travel on the real site to edit a locked day.
const isLocal = ["localhost", "127.0.0.1"].includes(location.hostname);
const nowOffset = isLocal && params.get("now") && !isNaN(new Date(params.get("now"))) ? new Date(params.get("now")) - Date.now() : 0;
const NOW = () => new Date(Date.now() + nowOffset);
const TODAY = () => R.dateKey(NOW());

const challengeId = (params.get("c") || CONFIG.challengeId).toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40) || "sadie-squad";

const COLORS = ["#ff8fb8", "#ff9f6b", "#f2c94c", "#7ccf9a", "#6fc3e8", "#9b8cff", "#d68fd6", "#8a5a44"];
const S = {
  store: null, uid: null, all: [], synced: false,
  // who's in the game right now: worked out fresh each time, so the day 1 reset lands on the dot
  get players() { return this.all.filter((p) => !R.isRemoved(CONFIG, p.id, NOW()) && !R.isCleared(CONFIG, p, NOW())); },
  get removed() { return R.isRemoved(CONFIG, this.uid, NOW()); },
  get cleared() { return this.all.some((p) => p.id === this.uid && R.isCleared(CONFIG, p, NOW())); },
  slow: false, viewDate: TODAY(), board: "total", tab: "today",
  sadie: null, stage: null, game: null, todayDirty: false,
  demoFriends: localStorage.getItem("sadie.demoFriends") !== "0",
};

const hash = (str) => { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const dayLabel = (k) => {
  const t = TODAY();
  if (k === t) return "TODAY";
  if (k === R.addDays(t, -1)) return "YESTERDAY";
  return R.parseKey(k).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }).toUpperCase();
};
const prettyDate = (k) => R.parseKey(k).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
const initials = (name) => (name || "?").trim().slice(0, 1).toUpperCase();
const until = (date) => {
  const ms = Math.max(0, date - NOW());
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
  return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : `${h}h ${m}m`;
};

// ───────────────────────── data ─────────────────────────
function demoPlayers() {
  if (S.store?.mode !== "demo" || !S.demoFriends) return [];
  const today = TODAY();
  const from = today < CONFIG.startDate ? R.addDays(today, -6) : CONFIG.startDate;
  const friends = [
    { id: "demo-mochi", name: "Mochi (demo)", color: "#9b8cff", game: 41, missOn: null },
    { id: "demo-bean", name: "Bean (demo)", color: "#7ccf9a", game: 18, missOn: 9 },
    { id: "demo-pickle", name: "Pickle (demo)", color: "#f2c94c", game: 63, missOn: 3 },
  ];
  return friends.map((f) => {
    const days = {}, proof = {};
    for (let k = from, i = 1; k <= today; k = R.addDays(k, 1), i++) {
      let n = Math.round(GOAL + 200 + hash(f.id + k) * 6000);
      if (f.missOn && R.dayNumber(CONFIG, k) === f.missOn) n = 6000 + Math.round(hash(k) * 3000);
      if (k === today) n = Math.round(n * Math.min(1, NOW().getHours() / 20));
      days[k] = n; proof[k] = hash(k + f.id) > 0.3;
    }
    return { ...f, days, proof, demo: true };
  });
}
const allPlayers = () => [...S.players.filter((p) => p.name), ...demoPlayers()];
const getMe = () => S.players.find((p) => p.id === S.uid && p.name) || null;
const stepsOf = (p, k) => p?.days?.[k] || 0;
const signupsOpen = () => R.registrationOpen(CONFIG, NOW());
const closesText = () => R.signupsCloseText(CONFIG);
// before a full reset: tell everyone they'll have to join again
const resetNote = () => (CONFIG.reset?.mode === "all" && NOW() < new Date(CONFIG.reset.at)
  ? `<b>Everyone starts fresh at ${esc(R.resetText(CONFIG))}</b>: join again after that, even if you're in now. Sign-ups close <b>${esc(closesText())}</b>.` : "");
// once the challenge is on, streaks & badges start from day 1 (practice days don't count)
const countFrom = () => (TODAY() >= CONFIG.startDate ? CONFIG.startDate : null);
const summary = () => R.gameSummary(CONFIG, allPlayers(), NOW());

// ───────────────────────── UI bits ─────────────────────────
let toastTimer;
function toast(msg, ms = 2600) {
  const t = $("#toast");
  t.innerHTML = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), ms);
}

function confetti(n = 70) {
  const colors = ["#ff8fb8", "#ffe08a", "#a6e6cf", "#cdbbff", "#bfe4ff", "#ff6f9f"];
  for (let i = 0; i < n; i++) {
    const c = document.createElement("i");
    c.className = "confetti";
    c.style.left = Math.random() * 100 + "vw";
    c.style.background = colors[i % colors.length];
    c.style.animationDuration = 1.6 + Math.random() * 1.8 + "s";
    c.style.animationDelay = Math.random() * 0.5 + "s";
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 4200);
  }
}

function modal(html, { onClose, dismissable = true } = {}) {
  const back = document.createElement("div");
  back.className = "modal-back";
  back.innerHTML = `<div class="modal px" role="dialog" aria-modal="true">${dismissable ? '<button class="x" aria-label="Close">✕</button>' : ""}${html}</div>`;
  const close = () => { back.remove(); onClose?.(); };
  if (dismissable) {
    back.addEventListener("click", (e) => { if (e.target === back) close(); });
    $(".x", back).onclick = close;
  }
  $("#modalRoot").appendChild(back);
  return { el: $(".modal", back), close };
}

function avatar(p, size = 40) {
  const out = p._out ? '<span class="ghost">💤</span>' : p._champ ? '<span class="ghost">👑</span>' : "";
  return `<div class="av" style="background:${esc(p.color || "#ff8fb8")};width:${size}px;height:${size}px">${esc(initials(p.name))}${out}</div>`;
}

let bubbleTimer;
function say(text, ms = 3800) {
  const b = $("#bubble");
  b.textContent = text; b.hidden = false;
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => (b.hidden = true), ms);
}
function sadieLine() {
  const me = getMe();
  const n = stepsOf(me, TODAY());
  const h = NOW().getHours();
  if (!me) return signupsOpen() ? "Mrrp? Join the challenge! I'm the referee 🐾" : "Already playing? Sign in so I can see you 👀";
  const st = R.playerStatus(CONFIG, me, NOW());
  if (st.out) return ["You're out… but I still love you 💕", "Nap club! Welcome 💤", "Cheer the others on! 📣"][Math.floor(Math.random() * 3)];
  if (h >= 22 || h < 6) return n >= GOAL ? "Safe! Now sleep… zzz 💤" : "It's late! Steps first, then sleep 😾";
  if (n >= GOAL) return ["10K!! You're SAFE 💖", "I'm so proud I could knock something off a table 🏆", "Treats for everyone! 🐟"][Math.floor(Math.random() * 3)];
  if (n >= GOAL * 0.75) return `Only ${fmt(GOAL - n)} to go! Almost safe! 🔥`;
  if (n >= GOAL * 0.4) return "Halfway-ish! Keep those paws moving 🐾";
  return ["Walkies?? 👀", "10,000 steps or you're OUT. No pressure 😼", "I walked to my food bowl. Your turn 🍽️", "Mrrp! Let's go!"][Math.floor(Math.random() * 4)];
}

// ───────────────────────── TODAY ─────────────────────────
function statusBanner(me, g) {
  const today = TODAY();
  const close = R.closeTime(today, CONFIG.graceHour);
  if (me && (g.statuses.get(me.id) || R.playerStatus(CONFIG, me, NOW())).knocked) {
    return `<div class="status px"><div class="big">R.I.P. 🪦</div><span class="pill out">OUT</span>
      <div class="sub">The referee has ruled: you're out. Check your grave on the Squad tab. You can still log for fun &amp; cheer everyone on. Pot: <b>${money(g.pot)}</b>${resetNote() ? `<br>${resetNote()}` : ""}</div></div>`;
  }
  if (!g.started) {
    const d = R.daysBetween(today, CONFIG.startDate);
    return `<div class="status px">
      <div class="big">${d === 1 ? "STARTS TOMORROW" : `STARTS IN ${d} DAYS`}</div><span class="pill wait">${signupsOpen() ? "SIGN-UPS OPEN" : "SIGN-UPS CLOSED"}</span>
      <div class="sub">Day 1 is <b>${esc(prettyDate(CONFIG.startDate))}</b>.${S.synced || g.entrants.length ? ` Pot so far: <b>${money(g.pot)}</b> (${g.entrants.length} ${g.entrants.length === 1 ? "player" : "players"}).` : ""}<br><span class="muted small">Practice logging now — practice days don't count.<br>${resetNote() || `Sign-ups ${signupsOpen() ? "close" : "closed"} <b>${esc(closesText())}</b>.`}</span></div>
    </div>`;
  }
  if (g.over) {
    const names = g.champions.map((p) => esc(p.name)).join(" & ");
    return `<div class="status px"><div class="big">🏆 GAME OVER</div><span class="pill wait">FINAL</span>
      <div class="sub"><b>${names}</b> ${g.champions.length > 1 ? "split" : "won"} the <b>${money(g.pot)}</b> pot!</div></div>`;
  }
  const dayN = R.dayNumber(CONFIG, today);
  if (!me) {
    return `<div class="status px"><div class="big">DAY ${dayN}</div><span class="pill wait">${signupsOpen() ? "SIGN-UPS OPEN" : "SPECTATING"}</span>
      <div class="sub">${g.alive.length}/${g.entrants.length} still standing · pot <b>${money(g.pot)}</b>${signupsOpen() ? `<br>Sign-ups close <b>${esc(closesText())}</b>.` : ""}</div></div>`;
  }
  const st = g.statuses.get(me.id) || R.playerStatus(CONFIG, me, NOW());
  if (st.out) {
    return `<div class="status px"><div class="big">NAP TIME 💤</div><span class="pill out">OUT</span>
      <div class="sub">You were knocked out on day ${st.dayNum} with ${fmt(st.steps)} steps${st.noProof ? " (no screenshot, so it didn't count)" : ""}. You can still log for fun &amp; cheer on the ${g.alive.length} survivors. Pot: <b>${money(g.pot)}</b></div></div>`;
  }
  const y = R.addDays(today, -1);
  const yOpen = R.dayNumber(CONFIG, y) >= 1 && R.isOpen(CONFIG, y, NOW()) && stepsOf(me, y) < GOAL;
  const warn = yOpen
    ? `<br>⚠️ <b>Yesterday isn't safe yet!</b> Log it in the next ${until(R.closeTime(y, CONFIG.graceHour))} or you're out.`
    : stepsOf(me, today) >= GOAL ? "<br>✅ Today is SAFE. Nice." : `<br>⏰ Today's steps are due in ${until(close)}.`;
  return `<div class="status px"><div class="big">DAY ${dayN}</div><span class="pill">ALIVE 💖</span>
    <div class="sub">${g.alive.length}/${g.entrants.length} still standing · pot <b>${money(g.pot)}</b>${warn}</div></div>`;
}

function badgesFor(me) {
  const from = countFrom();
  const counts = ([k]) => !from || k >= from;
  const best = Math.max(0, ...Object.entries(me?.days || {}).filter(counts).map(([, v]) => v));
  const bs = R.bestStreak(me || {}, GOAL, from);
  const total = R.totalSteps(me || {}, from);
  const list = [
    ["🐾", "FIRST PAW", total > 0],
    ["⭐", "10K CLUB", best >= GOAL],
    ["🔥", "3 DAY STREAK", bs >= 3],
    ["👑", "7 DAY STREAK", bs >= 7],
    ["⚡", "20K ZOOMIES", best >= 20000],
    ["🏔️", "100K TOTAL", total >= 100000],
    ["📸", "PROOF PRO", Object.entries(me?.proof || {}).filter(counts).filter(([, v]) => v).length >= 5],
    ["🐟", "SNACK CHAMP", (me?.game || 0) >= 30],
    ["🌙", "30 DAY LEGEND", bs >= 30],
  ];
  return list.map(([e, n, on]) => `<div class="badge ${on ? "" : "locked"}"><span class="e">${e}</span><span class="n">${n}</span></div>`).join("");
}

function renderToday() {
  const el = $("#tab-today");
  // don't wipe a number someone is typing or has nudged but not saved yet
  if ((el.contains(document.activeElement) && document.activeElement.tagName === "INPUT") || $("#stepInput.dirty", el)) { S.todayDirty = true; return; }
  S.todayDirty = false;
  const me = getMe();
  const g = summary();
  const today = TODAY();
  const started = today >= CONFIG.startDate;
  const minDate = started ? CONFIG.startDate : R.addDays(today, -6);
  if (S.viewDate > today) S.viewDate = today;
  if (S.viewDate < minDate) S.viewDate = minDate;
  const k = S.viewDate;
  const n = stepsOf(me, k);
  const pct = Math.min(1, n / GOAL);
  const open = R.isOpen(CONFIG, k, NOW());
  const dayN = R.dayNumber(CONFIG, k);
  const segs = Array.from({ length: 10 }, (_, i) => {
    const f = pct * 10 - i;
    return f >= 1 ? '<i class="on"></i>' : f > 0 ? `<i class="part" style="--p:${Math.round(f * 100)}%"></i>` : "<i></i>";
  }).join("");

  const saveNag = me && !S.store.account().google
    ? `<div class="notice px" style="margin-top:12px"><b>🔒 SAVE YOUR SPOT</b>Your spot only lives in this browser right now. One tap saves it to Google so it works anywhere.
        <button class="btn btn-pink btn-block" data-act="google" style="margin-top:8px">SAVE MY SPOT WITH GOOGLE</button></div>` : "";
  let controls = "";
  if (!me) {
    controls = doorHtml();
  } else if (open && R.shotOnly(CONFIG, k)) {
    // money on the line: these days can only be logged with a screenshot
    const practice = !R.needsProof(CONFIG, k);
    const due = R.closeTime(k, CONFIG.graceHour).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" });
    controls = `
      <button class="btn btn-pink btn-block btn-big" data-act="shot" style="margin-top:16px">📸 LOG WITH SCREENSHOT</button>
      <div class="center muted small" style="margin-top:8px">${n && me.proof?.[k] ? "📸 Screenshot proof saved ✓ Upload a new one to change it."
        : n && practice ? "✍️ Typed in earlier. To change it, upload a screenshot."
        : n ? `⚠️ <b>No screenshot yet, so this day won't count.</b> Upload one before ${esc(due)}.`
        : practice ? `<b>Screenshots are now required</b>, practice days too. Screenshot your health app and upload it. Due by ${esc(due)}.`
        : `Screenshot your health app and upload it. With money on the line, steps only count with a screenshot. Due by ${esc(due)}.`}</div>`;
  } else if (open) {
    controls = `
      <div class="log-row">
        <input id="stepInput" type="text" inputmode="numeric" autocomplete="off" enterkeyhint="done" value="${n ? fmt(n) : ""}" placeholder="type your steps" aria-label="Steps for ${esc(dayLabel(k))}" />
        <button class="btn btn-pink" data-act="set">SET</button>
      </div>
      <div class="quick">
        <button class="btn" data-add="-1000">-1,000</button>
        <button class="btn" data-add="-100">-100</button>
        <button class="btn" data-add="100">+100</button>
        <button class="btn" data-add="1000">+1,000</button>
      </div>
      <div class="center muted small" style="margin-top:4px">Tap the box to type any number, or nudge it, then hit SET</div>
      <button class="btn btn-sky btn-block" data-act="shot" style="margin-top:8px">📸 READ FROM SCREENSHOT</button>
      <div class="center muted small" style="margin-top:8px">${n ? (me.proof?.[k] ? "📸 Screenshot proof saved" : "✍️ Typed in — a screenshot adds proof") : `Due by ${R.closeTime(k, CONFIG.graceHour).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}`}</div>`;
  } else {
    controls = `<div class="locked">🔒 This day is closed. Final count: <b>${fmt(n)}</b>${me.proof?.[k] ? " 📸" : R.needsProof(CONFIG, k) && n ? " (no screenshot, so it didn't count)" : ""}</div>`;
  }

  // 7-day chart
  const days = Array.from({ length: 7 }, (_, i) => R.addDays(today, i - 6));
  const maxV = Math.max(GOAL * 1.4, ...days.map((d) => stepsOf(me, d)));
  const bars = days.map((d) => {
    const v = stepsOf(me, d);
    return `<button class="bar ${v >= GOAL ? "hit" : ""} ${d === k ? "sel" : ""}" data-day="${d}" ${d < minDate ? "disabled" : ""} title="${fmt(v)} steps">
      <b style="height:${(v / maxV) * 100}%"></b><small>${R.parseKey(d).toLocaleDateString(undefined, { weekday: "narrow" })}</small></button>`;
  }).join("");

  el.innerHTML = `
    ${statusBanner(me, g)}
    ${S.store.mode === "demo" ? `<div class="notice px"><b>DEMO MODE</b>Only this device can see this data${S.demoFriends ? " (Mochi, Bean &amp; Pickle are pretend friends)" : ""}. Add Firebase in <code>js/config.js</code> to play with real friends — see README.</div>` : ""}
    <div class="card px">
      <div class="datenav">
        <button data-nav="-1" ${k <= minDate ? "disabled" : ""} aria-label="Previous day">◀</button>
        <div class="d">${esc(dayLabel(k))}${dayN >= 1 ? `<br><span class="muted">DAY ${dayN}</span>` : !started ? '<br><span class="muted">PRACTICE</span>' : ""}</div>
        <button data-nav="1" ${k >= today ? "disabled" : ""} aria-label="Next day">▶</button>
      </div>
      <div class="steps-big ${n >= GOAL ? "done" : ""}">${fmt(n)}</div>
      <div class="steps-of">${n >= GOAL ? "✨ SAFE! Sade approves ✨" : `of ${fmt(GOAL)} · <b>${fmt(GOAL - n)}</b> to go`}</div>
      <div class="pbar">${segs}<span class="paw" style="left:${Math.max(4, Math.min(96, pct * 100))}%">🐾</span></div>
      ${controls}
      ${saveNag}
    </div>
    <div class="card px">
      <h2>📈 LAST 7 DAYS</h2>
      <div class="chart"><div class="goal-line" style="bottom:${(GOAL / maxV) * 100 * 0.82 + 18}%"><span>10K</span></div>${bars}</div>
    </div>
    <div class="card px">
      <h2>🎀 BADGES</h2>
      <div class="badges">${badgesFor(me)}</div>
    </div>`;

  // goal line: align with bar area (bars are 100% of chart minus label height ~18px)
  const chart = $(".chart", el), line = $(".goal-line", el);
  if (chart && line) {
    const barArea = chart.clientHeight - 10 - 18;
    line.style.bottom = `${18 + barArea * (GOAL / maxV)}px`;
  }

  const input = $("#stepInput", el);
  const goDay = (d) => { input?.classList.remove("dirty"); S.viewDate = d; renderToday(); };
  $$("[data-nav]", el).forEach((b) => (b.onclick = () => goDay(R.addDays(S.viewDate, +b.dataset.nav))));
  $$("[data-day]", el).forEach((b) => (b.onclick = () => goDay(b.dataset.day)));
  const typed = () => parseInt((input?.value || "").replace(/\D/g, ""), 10);
  // nudges only change the box; SET saves it
  $$("[data-add]", el).forEach((b) => (b.onclick = () => {
    const cur = isNaN(typed()) ? stepsOf(getMe(), k) : typed();
    input.value = fmt(Math.max(0, Math.min(150000, cur + +b.dataset.add)));
    input.classList.add("dirty");
  }));
  input?.addEventListener("focus", () => input.select());
  input?.addEventListener("input", () => input.classList.add("dirty"));
  const set = () => { const v = typed(); if (!isNaN(v)) { input.classList.remove("dirty"); input.blur(); logSteps(k, v); } };
  $('[data-act="set"]', el)?.addEventListener("click", set);
  input?.addEventListener("keydown", (e) => { if (e.key === "Enter") set(); });
  input?.addEventListener("blur", () => setTimeout(() => S.todayDirty && renderToday(), 200));
  $('[data-act="shot"]', el)?.addEventListener("click", () => $("#shotInput").click());
  $('[data-act="google"]', el)?.addEventListener("click", googleFlow);
  wireDoor(el);
}

async function logSteps(date, n, proofImg = null) {
  const me = getMe();
  if (!me) return onboarding();
  n = Math.max(0, Math.min(150000, Math.round(n)));
  $("#stepInput")?.classList.remove("dirty");
  if (!R.isOpen(CONFIG, date, NOW())) return toast("That day is closed 🔒");
  if (R.shotOnly(CONFIG, date) && !proofImg) return toast("Steps need a screenshot now 📸");
  const before = stepsOf(me, date);
  me.days = { ...(me.days || {}), [date]: n };
  me.proof = { ...(me.proof || {}), [date]: !!proofImg };
  renderAll();
  try {
    if (proofImg) await S.store.saveProof(date, n, proofImg);
    await S.store.setSteps(date, n, !!proofImg);
  } catch (err) {
    console.error(err);
    toast("Couldn't save 😿 Check your connection");
    return;
  }
  if (before < GOAL && n >= GOAL) {
    S.sadie?.celebrate();
    confetti();
    toast(`${dayLabel(date)} is SAFE! 🎉<br>Sade is so proud`);
    say("10K!!! You survive another day 💖");
  } else {
    S.sadie?.walkFor(2);
    toast(`Saved ${fmt(n)} steps 🐾`, 1600);
  }
}

// ───────────────────────── screenshot → steps ─────────────────────────
async function thumbnail(file, max = 560) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const s = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.62);
  } finally { URL.revokeObjectURL(url); }
}

async function handleShot(file) {
  const me = getMe();
  if (!me) return onboarding();
  let date = R.isOpen(CONFIG, S.viewDate, NOW()) ? S.viewDate : TODAY();
  const m = modal(`<h2 class="h2">📸 READING SCREENSHOT</h2>
    <div class="loader"><canvas></canvas><div class="small muted" style="margin-top:8px">Sade is squinting at the numbers…</div><div class="bar2"><b></b></div></div>`);
  drawSprite($(".loader canvas", m.el));
  let candidates = [];
  try {
    const { readSteps } = await import("./ocr.js");
    ({ candidates } = await readSteps(file, (p) => { const b = $(".bar2 b", m.el); if (b) b.style.width = `${Math.round(p * 100)}%`; }));
  } catch (err) {
    console.warn(err);
  }
  const previewUrl = URL.createObjectURL(file);
  const y = R.addDays(TODAY(), -1);
  const dateOpts = [TODAY(), y].filter((d) => R.isOpen(CONFIG, d, NOW()));
  if (!dateOpts.includes(date)) date = dateOpts[0];
  m.el.innerHTML = `<button class="x" aria-label="Close">✕</button>
    <h2 class="h2">📸 HOW MANY STEPS?</h2>
    <img class="shot-preview" src="${previewUrl}" alt="Your screenshot" />
    ${candidates.length ? `<div class="small">Tap your step count:</div><div class="chips">${candidates.map((c, i) => `<button class="btn ${i === 0 ? "sel" : ""}" data-c="${c}">${fmt(c)}</button>`).join("")}</div>`
      : `<div class="small">Couldn't read it automatically — type it in. The screenshot is still saved as proof.</div>`}
    <label class="lbl" for="ocrVal">STEPS</label>
    <input id="ocrVal" type="number" inputmode="numeric" value="${candidates[0] || ""}" />
    ${dateOpts.length > 1 ? `<label class="lbl">FOR WHICH DAY?</label><div class="chips">${dateOpts.map((d) => `<button class="btn ${d === date ? "sel" : ""}" data-d="${d}">${dayLabel(d)}</button>`).join("")}</div>` : ""}
    <button class="btn btn-pink btn-block btn-big" data-act="save" style="margin-top:12px">SAVE WITH PROOF ✓</button>`;
  const close = () => { URL.revokeObjectURL(previewUrl); m.close(); };
  $(".x", m.el).onclick = close;
  $$("[data-c]", m.el).forEach((b) => (b.onclick = () => { $$("[data-c]", m.el).forEach((x) => x.classList.remove("sel")); b.classList.add("sel"); $("#ocrVal").value = b.dataset.c; }));
  $$("[data-d]", m.el).forEach((b) => (b.onclick = () => { $$("[data-d]", m.el).forEach((x) => x.classList.remove("sel")); b.classList.add("sel"); date = b.dataset.d; }));
  $('[data-act="save"]', m.el).onclick = async () => {
    const v = parseInt($("#ocrVal").value, 10);
    if (isNaN(v)) return toast("Enter your steps first 🐾");
    const img = await thumbnail(file).catch(() => null);
    if (!img && R.shotOnly(CONFIG, date)) return toast("Couldn't read that image 😿 Try another screenshot");
    close();
    S.viewDate = date;
    logSteps(date, v, img || null);
  };
}

$("#shotInput").addEventListener("change", (e) => {
  const f = e.target.files?.[0];
  e.target.value = "";
  if (f) handleShot(f);
});

// ───────────────────────── SQUAD ─────────────────────────
function renderSquad() {
  const el = $("#tab-squad");
  const g = summary();
  const today = TODAY();
  const players = g.entrants.map((p) => {
    const st = g.statuses.get(p.id);
    const champ = g.champions.includes(p);
    const out = (g.started && st.out) || !!st.knocked; // referee knock-outs count even before day 1
    return { ...p, _st: st, _out: out, _champ: champ, _dead: out && !champ };
  });
  const totalFrom = g.started ? CONFIG.startDate : null;
  const val = {
    survival: (p) => stepsOf(p, today),
    today: (p) => stepsOf(p, today),
    total: (p) => R.totalSteps(p, totalFrom),
    arcade: (p) => p.game || 0,
  }[S.board];
  players.sort((a, b) => {
    if (S.board === "survival") {
      if (a._champ !== b._champ) return a._champ ? -1 : 1;
      if (a._out !== b._out) return a._out ? 1 : -1;
      if (a._out && b._out && a._st.day !== b._st.day) return a._st.day < b._st.day ? 1 : -1;
    }
    return val(b) - val(a);
  });
  // the bar matches the number beside it: share of the leader's total, or progress to today's goal
  const barMax = S.board === "total" ? Math.max(1, ...players.map(val)) : GOAL;
  const rows = players.map((p, i) => {
    const v = val(p);
    const medal = ["🥇", "🥈", "🥉"][i] || i + 1;
    const tag = p._st.knocked ? '<span class="tag out">OUT</span>' : !g.started ? "" : p._champ ? '<span class="tag champ">WINNER</span>' : p._out ? `<span class="tag out">OUT D${p._st.dayNum}</span>` : '<span class="tag alive">ALIVE</span>';
    const meta = S.board === "arcade" ? "🐟 best snack score" :
      S.board === "total" ? `🔥 ${R.currentStreak(p, GOAL, today, countFrom())} day streak` :
      `${p.proof?.[today] ? "📸 " : ""}${stepsOf(p, today) >= GOAL ? "safe today ✓" : `${fmt(GOAL - stepsOf(p, today))} to go`}`;
    return `<li class="${p.id === S.uid ? "me" : ""} ${p._out ? "out" : ""}" data-pid="${esc(p.id)}">
      <span class="rank">${medal}</span>${avatar(p)}
      <div style="min-width:0"><div class="nm">${p._dead ? `<s>${esc(p.name)}</s> <img class="grave-ico" src="${graveIcon()}" alt="(out)">` : esc(p.name)}</div><div class="meta">${tag} ${meta}</div>
        ${S.board !== "arcade" ? `<div class="mini"><b style="width:${Math.min(100, (v / barMax) * 100)}%"></b></div>` : ""}</div>
      <span class="val">${S.board === "arcade" ? v : fmt(v)}</span></li>`;
  }).join("");

  const champ = g.over ? `<div class="champ-banner px"><span class="crown">👑</span>
    <div class="pixel">${g.champions.map((p) => esc(p.name)).join(" &amp; ")}<br>${g.champions.length > 1 ? "SPLIT" : "WINS"} ${money(g.pot)}!</div></div>` : "";

  el.innerHTML = `
    ${champ}
    <div class="card px center">
      <h2 style="justify-content:center">💰 THE POT</h2>
      <div class="pot"><span class="coin">🪙</span> ${money(g.pot)}</div>
      <div class="small" style="margin-top:8px">${g.entrants.length} players × ${money(CONFIG.buyIn)} ·
        ${g.started ? `<b>${g.alive.length}</b> still standing` : `starts ${esc(prettyDate(CONFIG.startDate))}`}</div>
      <div class="row" style="justify-content:center;margin-top:10px">
        <button class="btn btn-butter" data-act="invite">💌 INVITE</button>
        <button class="btn" data-act="rules">📜 RULES</button>
      </div>
    </div>
    <div class="seg" role="tablist">
      ${[["total", "TOTAL"], ["survival", "SURVIVAL"], ["today", "TODAY"], ["arcade", "ARCADE"]].map(([k, l]) => `<button class="${S.board === k ? "active" : ""}" data-board="${k}">${l}</button>`).join("")}
    </div>
    <div class="card px" style="padding:6px 10px">
      ${rows ? `<ul class="board">${rows}</ul>` : `<p class="center muted">No one here yet. Invite your friends! 💌</p>`}
    </div>`;
  $$("[data-board]", el).forEach((b) => (b.onclick = () => { S.board = b.dataset.board; renderSquad(); }));
  $$("[data-pid]", el).forEach((li) => (li.onclick = () => {
    const p = players.find((q) => q.id === li.dataset.pid);
    p?._dead ? graveModal(p) : playerModal(p);
  }));
  $('[data-act="invite"]', el).onclick = invite;
  $('[data-act="rules"]', el).onclick = rulesModal;
}

function playerModal(p) {
  if (!p) return;
  const today = TODAY();
  const from = today < CONFIG.startDate ? R.addDays(today, -6) : CONFIG.startDate;
  const cells = [];
  for (let k = from; k <= today; k = R.addDays(k, 1)) {
    const v = stepsOf(p, k);
    const closed = !R.isOpen(CONFIG, k, NOW());
    const cls = v >= GOAL ? "hit" : closed && k >= CONFIG.startDate ? "miss" : "";
    const dn = R.dayNumber(CONFIG, k);
    cells.push(`<div class="daycell ${cls}"><b>${dn >= 1 ? "D" + dn : R.parseKey(k).getDate()}</b>${v ? (v / 1000).toFixed(1) + "k" : "–"}
      ${p.proof?.[k] ? `<br><button data-proof="${k}" aria-label="See proof">📸</button>` : ""}</div>`);
  }
  const st = p._st || R.playerStatus(CONFIG, p, NOW());
  const m = modal(`<div class="row">${avatar(p, 56)}<div><div class="pixel" style="font-size:12px">${esc(p.name)}</div>
      <div class="small muted">${st.knocked ? "Knocked out by the referee 🪦" : today < CONFIG.startDate ? "Ready to walk" : st.out ? `Knocked out day ${st.dayNum} (${fmt(st.steps)} steps)` : "Still standing 💖"}</div></div></div>
    <div class="row wrap small" style="margin:12px 0">
      <span>🔥 streak <b>${R.currentStreak(p, GOAL, today, countFrom())}</b></span>
      <span>🏅 best <b>${R.bestStreak(p, GOAL, countFrom())}</b></span>
      <span>👣 total <b>${fmt(R.totalSteps(p, today < CONFIG.startDate ? null : CONFIG.startDate))}</b></span>
      <span>🐟 <b>${p.game || 0}</b></span>
    </div>
    <div class="daygrid">${cells.join("")}</div>
    <p class="small muted">📸 = screenshot proof. Tap it to check their receipts.</p>`);
  $$("[data-proof]", m.el).forEach((b) => (b.onclick = () => showProof(p, b.dataset.proof)));
}

/** A knocked-out player's grave. Sade pays her respects (in her own way). */
function graveModal(p) {
  const st = p._st || R.playerStatus(CONFIG, p, NOW());
  // final total: day 1 up to and including the day they went out
  const total = st.knocked
    ? R.totalSteps(p) // knocked out by the referee: every step they ever logged
    : Object.entries(p.days || {}).reduce((s, [k, v]) => (k >= CONFIG.startDate && k <= st.day ? s + (v || 0) : s), 0);
  const m = modal(`<h2 class="h2" style="margin-top:0">🪦 HERE LIES ${esc(p.name)}</h2>
    <div class="grave-wrap"><canvas class="grave-canvas" aria-label="${esc(p.name)}'s gravestone: ${fmt(total)} steps. Sade poops on it, naps on top, and says you got lugged."></canvas></div>
    <p class="small muted center" style="margin:8px 0 0">${st.knocked ? "Knocked out by the referee." : st.noProof ? `No screenshot on day ${st.dayNum}, so it didn't count.` : `Missed 10K on day ${st.dayNum} with ${fmt(st.steps)} steps.`} Sade has thoughts.</p>
    <div class="row" style="justify-content:center;margin-top:10px">
      <button class="btn" data-act="again">▶ AGAIN</button>
      <button class="btn btn-sky" data-act="stats">📊 THEIR STATS</button>
    </div>`, { onClose: () => scene.stop() });
  const scene = playGrave($(".grave-canvas", m.el), { name: p.name, steps: total });
  $('[data-act="again"]', m.el).onclick = () => scene.replay();
  $('[data-act="stats"]', m.el).onclick = () => { scene.stop(); m.close(); playerModal(p); };
}

async function showProof(p, date) {
  const m = modal(`<h2 class="h2">📸 ${esc(p.name)} · ${esc(dayLabel(date))}</h2><div class="loader small">Loading…</div>`);
  if (p.demo) { m.el.querySelector(".loader").textContent = "Demo friends don't have real screenshots 😸"; return; }
  try {
    const proof = await S.store.getProof(p.id, date);
    m.el.querySelector(".loader").outerHTML = proof?.img
      ? `<img class="proof-img" src="${esc(proof.img)}" alt="Step screenshot" /><p class="small center">Logged: <b>${fmt(proof.steps)}</b> steps</p>`
      : `<p class="center muted">No screenshot found.</p>`;
  } catch {
    m.el.querySelector(".loader").textContent = "Couldn't load proof 😿";
  }
}

function rulesModal() {
  const graceTxt = new Date(2000, 0, 1, CONFIG.graceHour).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  modal(`<h2 class="h2">📜 THE RULES</h2>
    <ol class="steps-list">
      <li>Everyone puts in <b>${money(CONFIG.buyIn)}</b>. Pot = ${money(CONFIG.buyIn)} × players.</li>
      <li>Starting <b>${esc(prettyDate(CONFIG.startDate))}</b>, walk <b>${fmt(GOAL)} steps every single day</b>.</li>
      <li>Log each day's steps by <b>${graceTxt} the next day</b>. After that the day locks.</li>
      <li>Miss ${fmt(GOAL)} on any day (or forget to log) and you're <b>OUT</b> 💤</li>
      <li><b>Last one standing wins the whole pot.</b></li>
      <li>If everyone left gets knocked out on the same day, whoever walked the most that day wins. Exact tie = split.</li>
      <li><b>One spot per person.</b> New phone? Sign in with the same Google account. Don't join again.</li>
      ${resetNote() ? `<li>${resetNote()}</li>` : ""}
      <li>Sign-ups ${signupsOpen() ? "close" : "closed"} <b>${esc(closesText())}</b>. Players can still sign in after that.</li>
      <li><b>Screenshots are required</b>, practice days too: log your steps with a screenshot of your health app 📸. From day 1, no screenshot = the day doesn't count. Anyone can tap 📸 to check.</li>
    </ol>
    <p class="small muted">The app tracks the pot but doesn't hold any money — collect &amp; pay out between yourselves. Sade's rulings are final. 🐾</p>`);
}

async function invite() {
  const url = new URL(location.href.split("?")[0]);
  if (challengeId !== CONFIG.challengeId) url.searchParams.set("c", challengeId);
  const text = `Join Sade's Big 10K Step Challenge 🐾 ${money(CONFIG.buyIn)} buy-in, 10k steps a day, last one standing wins the pot!`;
  try {
    if (navigator.share) return await navigator.share({ title: CONFIG.appName, text, url: url.href });
  } catch { return; }
  try { await navigator.clipboard.writeText(`${text} ${url.href}`); toast("Invite link copied! 💌"); }
  catch { prompt("Copy this link:", url.href); }
}

// ───────────────────────── PLAY ─────────────────────────
async function renderPlay() {
  const el = $("#tab-play");
  const me = getMe();
  const localBest = +localStorage.getItem("sadie.gameBest") || 0;
  const best = Math.max(localBest, me?.game || 0);
  const top = allPlayers().filter((p) => p.game).sort((a, b) => b.game - a.game).slice(0, 3);
  el.innerHTML = `
    <div class="card px game-wrap"><canvas id="gameCanvas" aria-label="Sade's Snack Attack game"></canvas></div>
    <div class="card px">
      <h2>🐟 SADE'S SNACK ATTACK</h2>
      <p class="small" style="margin-top:0">Drag (or use ← →) to move Sade. Catch fish, grab golden fish for +5, and dodge the cucumbers — 3 scares and she's done.</p>
      <div class="row spread"><span class="pixel" style="font-size:10px">YOUR BEST</span><span class="pixel" id="myBest">${best}</span></div>
      <button class="btn btn-block" id="soundBtn" style="margin-top:12px">${isMuted() ? "🔇 SOUND: OFF" : "🔊 SOUND: ON"}</button>
      ${top.length ? `<h2 style="margin-top:16px">🏆 TOP CATS</h2>${top.map((p, i) => `<div class="row spread small"><span>${["🥇", "🥈", "🥉"][i]} ${esc(p.name)}</span><b>${p.game}</b></div>`).join("")}` : ""}
    </div>`;
  $("#soundBtn").onclick = (e) => { setMuted(!isMuted()); e.target.textContent = isMuted() ? "🔇 SOUND: OFF" : "🔊 SOUND: ON"; };
  S.game?.stop();
  S.game = createGame($("#gameCanvas"), {
    best,
    onOver: (score) => {
      const prev = Math.max(+localStorage.getItem("sadie.gameBest") || 0, getMe()?.game || 0);
      if (score > prev) {
        localStorage.setItem("sadie.gameBest", score);
        $("#myBest") && ($("#myBest").textContent = score);
        if (getMe()) S.store.setGameBest(score).catch(console.error);
        toast(`New best: ${score} 🐟`);
      }
    },
  });
}

// ───────────────────────── SADE ─────────────────────────
function renderSadie() {
  const el = $("#tab-sadie");
  el.innerHTML = `
    <div class="card px">
      <h2>🐱 MEET THE REFEREE</h2>
      <ul class="facts">${CONFIG.sadieFacts.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>
    </div>
    <div class="card px stage"><canvas id="stageCanvas" aria-label="3D pixel Sade"></canvas></div>
    <div class="row wrap" style="justify-content:center">
      <button class="btn btn-pink" data-s="pet">💕 PET</button>
      <button class="btn btn-butter" data-s="party">🎉 PARTY</button>
      <button class="btn btn-lilac" data-s="nap">💤 NAP</button>
      <button class="btn btn-mint" data-s="walk">🐾 WALK</button>
    </div>
    <button class="btn btn-block" data-s="intro">▶ REPLAY THE INTRO MOVIE</button>
    <div class="card px">
      <h2>📷 SADE GALLERY</h2>
      <div class="gallery">
        ${CONFIG.sadiePhotos.map((p, i) => `<figure class="photo" data-i="${i}"><img src="${esc(p.src)}" alt="${esc(p.caption || "Sade")}" loading="lazy" /><figcaption>${esc(p.caption || "")}</figcaption></figure>`).join("")}
      </div>
    </div>`;

  // tap a photo to see it big
  $$(".photo", el).forEach((f) => {
    $("img", f).onerror = () => { f.hidden = true; };
    f.onclick = () => {
      const p = CONFIG.sadiePhotos[+f.dataset.i];
      modal(`<img class="proof-img" src="${esc(p.src)}" alt="${esc(p.caption || "Sade")}" /><p class="center" style="margin-bottom:0">${esc(p.caption || "")}</p>`);
    };
  });

  $$("[data-s]", el).forEach((b) => (b.onclick = () => {
    const s = S.stage;
    switch (b.dataset.s) {
      case "pet": s?.pet(); meow(); break;
      case "party": s?.setState("idle"); s?.celebrate(); confetti(40); break;
      case "nap": s?.setState(s.state === "sleep" ? "idle" : "sleep"); break;
      case "walk": s?.setState(s.state === "walk" ? "idle" : "walk"); break;
      case "intro": playIntro(); break;
    }
  }));
  startStage();
}

async function startStage() {
  S.stage?.dispose(); S.stage = null;
  const c = $("#stageCanvas");
  if (!c) return;
  try {
    const { createSadie } = await import("./sadie3d.js");
    if (S.tab !== "sadie" || !document.contains(c)) return;
    S.stage = createSadie(c, { mode: "companion", pixelSize: 2 });
    c.onclick = () => { S.stage?.pet(); meow(); };
  } catch (err) { console.warn("3D unavailable", err); c.replaceWith(Object.assign(document.createElement("p"), { className: "center", textContent: "🐱 (3D Sade needs WebGL)" })); }
}

// ───────────────────────── ME ─────────────────────────
let installEvt = null;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; if (S.tab === "me") renderMe(); });
const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

function renderMe() {
  const el = $("#tab-me");
  const me = getMe();
  const install = isStandalone()
    ? `<p class="small">✅ Installed! You're using the app.</p>`
    : installEvt
      ? `<button class="btn btn-pink btn-block" data-act="install">⬇ INSTALL THE APP</button>`
      : isIOS
        ? `<ol class="steps-list small"><li>Open this page in <b>Safari</b></li><li>Tap the <b>Share</b> button (□↑)</li><li>Choose <b>Add to Home Screen</b></li></ol>`
        : `<ol class="steps-list small"><li>Open this page in <b>Chrome</b></li><li>Tap the <b>⋮</b> menu</li><li>Choose <b>Install app</b> / <b>Add to Home screen</b></li></ol>`;
  el.innerHTML = `
    <div class="card px">
      <h2>🙋 ME</h2>
      ${me ? meCard(me) : doorHtml()}
    </div>
    <div class="card px"><h2>📱 GET THE APP</h2>${install}
      <p class="small muted">It's free — no app store. It installs straight from this website and gets an icon on your home screen. If the app asks you to sign in, use the <b>same Google account</b> and your spot will be there.</p></div>
    <div class="card px">
      <h2>👣 GETTING YOUR STEPS</h2>
      <p class="small" style="margin-top:0">Phones don't let websites read health data, so here's the quickest way:</p>
      <details open><summary>🟦 SAMSUNG HEALTH</summary><ol class="steps-list small">
        <li>Open Samsung Health and take a screenshot of your steps</li>
        <li>Tap <b>Share</b> on the screenshot → choose <b>Sade's Big 10K</b> (needs the app installed)</li>
        <li>Sade reads the number → tap <b>Save</b>. Done, with proof!</li></ol></details>
      <details><summary>🍎 IPHONE (APPLE HEALTH)</summary><ol class="steps-list small">
        <li>Screenshot the Health app's Steps page</li>
        <li>In Sade's Big 10K, tap the <b>📸 screenshot</b> button on the Today tab and pick it</li></ol></details>
      <details><summary>🟩 GOOGLE FIT / FITBIT / ANYTHING</summary><ol class="steps-list small">
        <li>Screenshot it and share it to the app (Android) or use the <b>📸 screenshot</b> button on the Today tab</li>
        <li>A screenshot is always required, practice days too</li></ol></details>
    </div>
    <div class="card px">
      <h2>🎮 THE GAME</h2>
      <div class="row wrap">
        <button class="btn" data-act="rules">📜 RULES</button>
        <button class="btn btn-butter" data-act="invite">💌 INVITE</button>
      </div>
      <p class="small muted">Game code: <code>${esc(challengeId)}</code> · Pot ${money(summary().pot)}</p>
      ${S.store.mode === "demo" ? `<label class="small row" style="margin-top:8px"><input type="checkbox" id="demoToggle" ${S.demoFriends ? "checked" : ""}/> Show pretend demo friends</label>` : ""}
      ${S.store.mode === "demo" ? `<p class="small muted" style="margin-bottom:4px">Demo tools:</p><button class="btn" data-demo="out">PRETEND I'M ON A NEW PHONE</button><button class="btn" data-demo="old">PRETEND I HAVE AN OLD SPOT</button>` : ""}
      ${me ? `<button class="btn btn-ghost" data-act="leave">Leave this challenge</button>` : ""}
    </div>
    ${D ? D.resetPanel(CONFIG, challengeId, S.all, NOW()) : ""}
    <p class="center small muted">Made with 💕 for Sade · v1</p>`;

  wireDoor(el);
  D?.wireReset(el, CONFIG, challengeId, toast);
  $('[data-act="google"]', el)?.addEventListener("click", googleFlow);
  $$("[data-demo]", el).forEach((b) => (b.onclick = () => { b.dataset.demo === "out" ? S.store.demoSignOut() : S.store.demoOldSpot(); location.reload(); }));
  $('[data-act="install"]', el)?.addEventListener("click", async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; renderMe(); });
  $('[data-act="edit"]', el)?.addEventListener("click", () => profileForm(true));
  $('[data-act="rules"]', el).onclick = rulesModal;
  $('[data-act="invite"]', el).onclick = invite;
  $("#demoToggle")?.addEventListener("change", (e) => { S.demoFriends = e.target.checked; localStorage.setItem("sadie.demoFriends", e.target.checked ? "1" : "0"); renderAll(); });
  $('[data-act="leave"]', el)?.addEventListener("click", () => {
    const m = modal(`<h2 class="h2">LEAVE?</h2><p>This deletes your spot and all your steps, and takes you out of the pot. ${signupsOpen() ? "" : "<b>Sign-ups have closed, so you can't join again.</b> "}Sade will be sad. 😿</p>
      <div class="row"><button class="btn" data-no>STAY</button><button class="btn btn-pink" data-yes>LEAVE</button></div>`);
    $("[data-no]", m.el).onclick = m.close;
    $("[data-yes]", m.el).onclick = async () => { await S.store.leave(); m.close(); toast("You left the challenge"); renderAll(); };
  });
}

// ───────────────────────── Google: keep your spot on any browser/phone ─────────────────────────
function meCard(me) {
  const acc = S.store.account();
  const st = R.playerStatus(CONFIG, me, NOW());
  return `<div class="row">${avatar(me, 56)}<div class="grow" style="min-width:0"><div class="pixel" style="font-size:12px">${esc(me.name)}</div>
      <div class="small"><b>${st.out ? "🪦 You're out" : "✓ You're in"}</b></div>
      ${acc.google ? `<div class="small muted" style="overflow-wrap:anywhere">${esc(acc.email)}</div>` : ""}</div>
      <button class="btn" data-act="edit">EDIT</button></div>
    ${acc.google
      ? `<p class="small" style="margin-bottom:0">🔒 Your spot is saved to this Google account. On a new phone or browser, tap <b>CONTINUE WITH GOOGLE</b> and pick the same one. ${resetNote() || "Don't join again."}</p>
        <button class="btn btn-ghost" data-act="continue">Not you? Switch account</button>`
      : `<p class="small">⚠️ Your spot only lives in <b>this browser</b>. Save it to Google so you can't lose it.</p>
        <button class="btn btn-pink btn-block" data-act="google">🔒 SAVE MY SPOT WITH GOOGLE</button>`}`;
}

// Messenger, Instagram & co open links in their own mini browser, where Google often refuses to sign in.
const inAppBrowser = /FBAN|FBAV|FB_IAB|Instagram|Snapchat|musical_ly|BytedanceWebview|TikTok|\bLine\/|; wv\)/i.test(navigator.userAgent);
const inAppNote = () => (inAppBrowser ? `<div class="notice px" style="margin:12px 0"><b>OPEN IN ${isIOS ? "SAFARI" : "CHROME"} FIRST</b>You're inside another app's browser, and Google often won't sign in here. Copy the link and paste it in ${isIOS ? "Safari" : "Chrome"}.
  <button class="btn btn-butter btn-block" data-act="copylink" style="margin-top:8px">COPY LINK</button></div>` : "");
const GOOGLE_BTN = `<button class="btn btn-pink btn-block btn-big" data-act="continue" style="margin-top:12px">CONTINUE WITH GOOGLE</button>`;

/** What someone with no spot on this phone sees (Today, Me): always a way in or back in. */
function doorHtml() {
  if (S.store.mode === "offline") return `<div class="locked">😿 <b>Can't connect right now.</b><br>Your steps are safe. Check your internet and try again.</div>
    <button class="btn btn-pink btn-block" data-act="retry" style="margin-top:12px">TRY AGAIN</button>`;
  if (!S.synced) return `<div class="locked">${S.slow ? "😿 <b>This is taking a while.</b><br>Check your internet and try again." : "Looking for your spot… 🐾"}</div>
    ${S.slow ? '<button class="btn btn-pink btn-block" data-act="retry" style="margin-top:12px">TRY AGAIN</button>' : ""}`;
  const acc = S.store.account();
  if (S.removed) return `<div class="locked"><b>This spare spot was removed.</b><br>${acc.google ? `You're signed in as <b>${esc(acc.email)}</b>. ` : ""}Sign in with the Google account your main spot uses. Stuck? Message whoever invited you.</div>${inAppNote()}${GOOGLE_BTN}`;
  const open = signupsOpen();
  if (S.cleared) return `<div class="locked"><b>Practice is over, so this spot was cleared.</b><br>${open ? `Playing for real? Join again before <b>${esc(closesText())}</b>.` : "Sign-ups have closed."}</div>${open && !acc.google ? inAppNote() + GOOGLE_BTN : ""}
    ${open && acc.google ? `<button class="btn btn-pink btn-block btn-big" data-act="new" style="margin-top:12px">JOIN AGAIN</button><p class="small muted center" style="overflow-wrap:anywhere">Signed in as ${esc(acc.email)}</p>` : ""}
    ${acc.google ? '<button class="btn btn-ghost btn-block" data-act="continue">Not you? Switch account</button>' : ""}`;
  if (acc.google) return `<div class="locked">No spot found for <b>${esc(acc.email)}</b>.${open ? "" : "<br>Sign-ups have closed. If you're already playing, you used a different Google account."}</div>
    <button class="btn btn-pink btn-block btn-big" data-act="continue" style="margin-top:12px">SWITCH ACCOUNT</button>
    ${open ? '<button class="btn btn-block" data-act="new" style="margin-top:6px">I\'M NEW: JOIN THE CHALLENGE</button>' : ""}`;
  return `${inAppNote()}${open ? "" : `<div class="locked"><b>Already playing? Sign in here.</b><br>Sign-ups closed ${esc(closesText())}.</div>`}
    ${GOOGLE_BTN}
    <p class="small muted center" style="margin:8px 0 0">${open ? "New or already joined, it's the same button. If you have a spot, you'll go straight to it." : "Use the same Google account you joined with."}</p>`;
}
function wireDoor(el) {
  $$('[data-act="continue"]', el).forEach((b) => (b.onclick = continueFlow));
  $$('[data-act="new"]', el).forEach((b) => (b.onclick = () => profileForm()));
  $$('[data-act="retry"]', el).forEach((b) => (b.onclick = () => location.reload()));
  $$('[data-act="copylink"]', el).forEach((b) => (b.onclick = async () => {
    try { await navigator.clipboard.writeText(location.href); toast("Link copied 📋"); } catch { prompt("Copy this link:", location.href); }
  }));
}

/** Sign in. Restarts the app as that Google account; if it has no spot, the app then asks before making one. */
async function continueFlow() {
  try {
    const { result } = await S.store.continueWithGoogle(NOW);   // popup opens straight from this tap
    if (result === "welcome-back") toast("Welcome back! 💖");
    else sessionStorage.setItem("sadie.noSpot", "1");
    setTimeout(() => location.reload(), result === "welcome-back" ? 700 : 0);
  } catch (err) { googleError(err); }
}

async function googleFlow() {
  try {
    const { result } = await S.store.useGoogle({
      hasSpot: !!getMe(),
      confirmSwitch: () => new Promise((ok) => {
        const m = modal(`<h2 class="h2">YOU'RE ALREADY IN!</h2><p>That Google account is already in use in another browser. Combine <b>${esc(getMe()?.name || "")}</b> here with that spot? You'll keep the best steps from each day — nothing is lost.</p>
          <div class="row"><button class="btn" data-no>CANCEL</button><button class="btn btn-pink" data-yes>COMBINE</button></div>`);
        $("[data-no]", m.el).onclick = () => { m.close(); ok(false); };
        $("[data-yes]", m.el).onclick = () => { m.close(); ok(true); };
      }),
    });
    if (result === "linked") { toast("Spot saved to Google 🔒"); renderAll(); }
    if (result === "switched") { toast("Welcome back! 💖"); setTimeout(() => location.reload(), 600); }
  } catch (err) { googleError(err); }
}

function googleError(err) {
  console.error(err);
  const c = err?.code || "";
  if (c.includes("popup-closed") || c.includes("cancelled-popup")) return toast("The Google window closed. Tap again when you're ready 🐾");
  if (c.includes("popup-blocked")) return toast("Your browser blocked the Google window — allow pop-ups and try again");
  if (c.includes("operation-not-allowed") || c.includes("unauthorized-domain")) return toast("Google sign-in isn't switched on yet 😿");
  if (c.includes("disallowed") || inAppBrowser) return toast(`Google won't sign in here. Open this page in ${isIOS ? "Safari" : "Chrome"} instead`, 5000);
  toast("Couldn't reach Google 😿 Try again");
}

// ───────────────────────── onboarding ─────────────────────────
/** Opens the right step for someone with no spot on this phone. */
function onboarding() {
  if (getMe() || !S.store || document.querySelector("#modalRoot .door")) return;
  const noSpot = S.synced && !S.removed && !S.cleared && S.store.account().google;
  const m = modal(`<div class="door"><div class="center"><canvas class="logo-sprite" style="width:64px;height:64px"></canvas></div>
    <h2 class="h2" style="justify-content:center">${noSpot ? (signupsOpen() ? "ARE YOU NEW HERE?" : "NO SPOT FOUND") : S.cleared ? "FRESH START" : signupsOpen() ? "JOIN OR SIGN IN" : "SIGN IN"}</h2>
    ${noSpot || !signupsOpen() ? "" : `<p class="center" style="margin-bottom:0">Walk <b>${fmt(GOAL)} steps every day</b> from ${esc(prettyDate(CONFIG.startDate))}. Miss a day and you're out. Last one standing wins the pot.</p>`}
    ${noSpot && signupsOpen() ? '<p class="small center">Already joined? You probably used a <b>different Google account</b>. Switch to that one so you don\'t end up with two spots.</p>' : ""}
    ${doorHtml()}
    <button class="btn btn-ghost btn-block" data-act="rules">read the full rules</button></div>`);
  drawSprite($("canvas", m.el));
  wireDoor(m.el);
  $$('[data-act="new"]', m.el).forEach((b) => (b.onclick = () => { m.close(); profileForm(); }));
  $('[data-act="rules"]', m.el).onclick = rulesModal;
}

/** Name & colour: for a new player (after Google), or editing. */
function profileForm(editing = false) {
  const me = getMe();
  if (!editing && (me || !signupsOpen())) return renderAll();
  const acc = S.store.account();
  let color = me?.color || COLORS[Math.floor(Math.random() * COLORS.length)];
  const m = modal(`
    <div class="center"><canvas class="logo-sprite" style="width:64px;height:64px"></canvas></div>
    <h2 class="h2" style="justify-content:center">${editing ? "EDIT PROFILE" : "JOIN THE SQUAD"}</h2>
    ${editing ? "" : `<p class="small muted center" style="margin:0;overflow-wrap:anywhere">Signed in as <b>${esc(acc.email)}</b></p>`}
    <label class="lbl" for="nm">YOUR NAME</label>
    <input id="nm" type="text" maxlength="20" autocomplete="nickname" value="${esc(me?.name || localStorage.getItem("sadie.name") || "")}" placeholder="e.g. Steph" />
    <label class="lbl">YOUR COLOUR</label>
    <div class="swatches">${COLORS.map((c) => `<button style="background:${c}" data-col="${c}" class="${c === color ? "sel" : ""}" aria-label="Colour ${c}"></button>`).join("")}</div>
    ${editing ? "" : `<label class="small row" style="margin-top:14px;align-items:flex-start"><input type="checkbox" id="agree" style="margin-top:4px"/> <span>I'm in for <b>${money(CONFIG.buyIn)}</b>, and this is my only spot. I'll walk ${fmt(GOAL)} steps every day from ${esc(prettyDate(CONFIG.startDate))} — miss one and I'm out.</span></label>${resetNote() ? `<p class="small">This is a practice spot. ${resetNote()}</p>` : ""}`}
    <button class="btn btn-pink btn-block btn-big" data-act="go" style="margin-top:14px">${editing ? "SAVE" : "I'M IN! 🐾"}</button>
    ${editing ? "" : `<button class="btn btn-ghost btn-block" data-act="rules">read the full rules</button>`}`);
  drawSprite($("canvas", m.el));
  $$("[data-col]", m.el).forEach((b) => (b.onclick = () => { color = b.dataset.col; $$("[data-col]", m.el).forEach((x) => x.classList.toggle("sel", x === b)); }));
  $('[data-act="rules"]', m.el)?.addEventListener("click", rulesModal);
  const go = $('[data-act="go"]', m.el);
  go.onclick = async () => {
    const name = $("#nm", m.el).value.trim().slice(0, 20);
    if (!name) return toast("What's your name? 🐾");
    const k = R.nameKey(name);
    const twin = (!editing || k !== R.nameKey(me.name)) && allPlayers().find((p) => p.id !== S.uid && R.nameKey(p.name) === k);
    if (twin) return editing ? toast(`There's already a ${esc(twin.name)}. Pick another name 🐾`) : nameTaken(twin, m);
    if (!editing && !$("#agree", m.el).checked) return toast("Tick the box to accept the rules 📜");
    if (!editing && !signupsOpen()) { m.close(); toast("Sign-ups have closed 😿"); return renderAll(); }
    localStorage.setItem("sadie.name", name);
    go.disabled = true;
    let result;
    const fresh = S.cleared; // joining again after the reset
    try { editing ? await S.store.saveProfile({ name, color }) : ({ result } = await S.store.createSpot({ name, color, now: NOW() })); }
    catch (err) { console.error(err); go.disabled = false; return toast("Couldn't save 😿 Check your connection"); }
    m.close();
    if (fresh && result === "joined") localStorage.removeItem("sadie.gameBest"); // snack scores start fresh too
    if (result === "welcome-back") toast("Welcome back! You're already in 💖");
    else if (!editing) { toast(`Welcome, ${esc(name)}! 💖`); S.sadie?.celebrate(); say(`Hi ${name}! I'm the referee 😼`); }
    renderAll();
  };
  setTimeout(() => $("#nm", m.el)?.focus(), 50);
}

/** Same name as someone already playing: most likely the same person on another account. */
function nameTaken(twin, form) {
  const m = modal(`<h2 class="h2">THERE'S ALREADY A ${esc(twin.name.toUpperCase())}</h2><div class="row">${avatar(twin, 56)}<b>Is that you?</b></div>
    <button class="btn btn-pink btn-block" data-yes style="margin-top:12px">YES, THAT'S ME</button>
    <button class="btn btn-block" data-no style="margin-top:6px">NO, I'LL PICK ANOTHER NAME</button>`);
  $("[data-no]", m.el).onclick = () => { m.close(); const i = $("#nm", form.el); i?.focus(); i?.select(); };
  $("[data-yes]", m.el).onclick = () => {
    m.close(); form.close();
    const b = modal(`<h2 class="h2">LET'S GET YOU BACK IN</h2><p>You already have a spot, so don't make another one.</p>
      <ol class="steps-list small"><li><b>Used a different Google account?</b> Switch to it here.</li>
      <li><b>Joined before we used Google?</b> Open the app on the phone and browser you first joined with, then tap <b>SAVE MY SPOT WITH GOOGLE</b>.</li>
      <li><b>Still stuck?</b> Message whoever invited you.</li></ol>
      <button class="btn btn-pink btn-block" data-act="continue">SWITCH ACCOUNT</button>`);
    wireDoor(b.el);
  };
}

// ───────────────────────── intro movie ─────────────────────────
async function playIntro() {
  const intro = $("#intro");
  intro.hidden = false;
  $("#introTitle").hidden = true;
  $("#introSteps").textContent = "0";
  S.stage?.dispose(); S.stage = null;
  let sad = null, tune = null, done = false;
  const onHide = () => { if (document.hidden) { tune?.stop(0.1); tune = null; } };
  document.addEventListener("visibilitychange", onHide);
  const finish = () => {
    if (done) return;
    done = true;
    document.removeEventListener("visibilitychange", onHide);
    tune?.stop();
    sad?.dispose();
    intro.hidden = true;
    $("#introStart").hidden = true;
    localStorage.setItem("sadie.introSeen", "1");
    if (S.tab === "sadie") startStage();
    if (S.synced && !getMe() && signupsOpen()) onboarding();
  };
  $("#introGo").onclick = () => { ding(); finish(); };
  $("#introSkip").onclick = finish;

  const loading = import("./sadie3d.js"); // start downloading three.js straight away
  // Browsers only allow sound after a tap, so first-time visitors get a PRESS START screen.
  if (!navigator.userActivation?.isActive) {
    const start = $("#introStart");
    drawSprite($("canvas", start));
    start.hidden = false;
    await new Promise((res) => (start.onclick = res));
    start.hidden = true;
    if (done) return;
  }
  unlockAudio();
  try {
    const { createSadie } = await loading;
    if (done) return;
    const px = Math.max(2, Math.round(Math.min(innerWidth, innerHeight) / 340));
    sad = createSadie($("#introCanvas"), {
      mode: "intro", pixelSize: px,
      onProgress: (p) => { $("#introSteps").textContent = fmt(p * 10000); },
      onFinale: () => { setTimeout(() => { $("#introTitle").hidden = false; }, 700); },
    });
    tune = startIntroMusic();
  } catch (err) {
    console.warn("intro unavailable", err);
    finish();
  }
}

// ───────────────────────── companion ─────────────────────────
async function startCompanion() {
  try {
    const { createSadie } = await import("./sadie3d.js");
    const h = NOW().getHours();
    S.sadie = createSadie($("#companionCanvas"), { mode: "companion", pixelSize: 2, state: h >= 23 || h < 6 ? "sleep" : "idle" });
    $("#companion").onclick = () => {
      if (S.sadie.state === "sleep") { S.sadie.setState("idle"); say("Mrrrp?! I was napping 😾"); return; }
      S.sadie.pet(); say(sadieLine());
    };
    setTimeout(() => say(sadieLine()), 1500);
  } catch (err) {
    console.warn("companion unavailable", err);
    $("#companion").hidden = true;
  }
}

// ───────────────────────── tabs & boot ─────────────────────────
function showTab(name) {
  S.tab = name;
  $$(".tabbar button").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
  $$(".tab").forEach((t) => t.classList.toggle("active", t.id === `tab-${name}`));
  if (name !== "play") { S.game?.stop(); S.game = null; }
  if (name !== "sadie") { S.stage?.dispose(); S.stage = null; }
  $("#companion").hidden = name === "play" || name === "sadie";
  ({ today: renderToday, squad: renderSquad, play: renderPlay, sadie: renderSadie, me: renderMe })[name]();
  scrollTo({ top: 0 });
}
$$(".tabbar button").forEach((b) => (b.onclick = () => showTab(b.dataset.tab)));

function renderAll() {
  $("#modeBadge").textContent = S.store?.mode === "online" ? "● ONLINE" : S.store?.mode === "offline" ? "OFFLINE" : "DEMO";
  $("#modeBadge").classList.toggle("online", S.store?.mode === "online");
  if (S.tab === "today") renderToday();
  if (S.tab === "squad") renderSquad();
  if (S.tab === "me") renderMe();
}

async function checkSharedScreenshot() {
  if (!params.has("shared") || !("caches" in window)) return;
  history.replaceState(null, "", location.pathname + (params.get("c") ? `?c=${params.get("c")}` : ""));
  try {
    const cache = await caches.open("sadie-share");
    const res = await cache.match("shared-image");
    if (!res) return;
    const blob = await res.blob();
    await cache.delete("shared-image");
    handleShot(new File([blob], "shared.png", { type: blob.type || "image/png" }));
  } catch (err) { console.warn(err); }
}

let D = null; // demo tools, demo mode only

/** Redraw at the moment of the day 1 reset, if the app is open. */
function watchReset() {
  const wait = new Date(CONFIG.reset?.at) - NOW();
  if (!CONFIG.reset || CONFIG.reset.mode === "off" || !(wait > 0) || wait > 2e9) return;
  setTimeout(() => { renderAll(); if (S.synced && !getMe() && signupsOpen()) onboarding(); }, wait + 50);
}

async function boot() {
  drawSprite($(".logo-sprite"));
  $$("canvas[data-icon]").forEach((c) => drawIcon(c, c.dataset.icon));
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register("./sw.js").catch((e) => console.warn("SW", e));
    // an update was installed: reload once so the page and its scripts are the same version
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (hadController && !sessionStorage.getItem("sadie.reloaded")) { sessionStorage.setItem("sadie.reloaded", "1"); location.reload(); }
    });
  }
  const firstVisit = !localStorage.getItem("sadie.introSeen");
  if (firstVisit) playIntro();

  S.store = await createStore(CONFIG, challengeId);
  S.uid = S.store.uid;
  if (S.store.mode === "demo") { D = await import("./demo-reset.js"); CONFIG.reset = D.demoReset(CONFIG); }
  let first = true;
  S.store.watchPlayers((list, synced) => {
    S.all = list;
    S.synced = synced;
    renderAll();
    // only once we know for sure whether they have a spot
    if (first && (synced || getMe())) {
      first = false;
      const back = sessionStorage.getItem("sadie.noSpot");
      sessionStorage.removeItem("sadie.noSpot");
      if (!getMe() && $("#intro").hidden && (signupsOpen() || back)) onboarding();
      checkSharedScreenshot();
    }
  });
  setTimeout(() => { if (!S.synced) { S.slow = true; if (!getMe()) renderAll(); } }, 12000);
  renderAll();
  startCompanion();
  watchReset();
  // keep countdowns & day rollover fresh
  setInterval(() => { if (S.tab === "today" && !$("#modalRoot").children.length) renderToday(); }, 60000);
}
boot();
