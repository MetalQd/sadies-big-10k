// Demo only: a made-up squad to rehearse the day 1 reset on. Never loaded on the real site.
// Everything here lives in this browser's storage; none of it can reach the real game.
import * as R from "./rules.js";

const RESET_KEY = "sadie.demo.reset", BACKUP_KEY = "sadie.demo.backup";
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };

/** The reset picked in the demo panel, on top of the real config's date. */
export function demoReset(cfg) { return { ...cfg.reset, ...(read(RESET_KEY) || {}) }; }

/** Every record of a game: { key: raw text }. Same thing the live backup saves: players + screenshots. */
export function dump(game) {
  const out = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k === `sadie.local.${game}` || k.startsWith(`sadie.local.${game}.proof.`)) out[k] = localStorage.getItem(k); }
  return out;
}
const same = (a, b) => { const ka = Object.keys(a); return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]); };

/** Save a copy and read it back. Throws if the copy isn't identical, so a reset can't go ahead without one. */
export function backup(game) {
  const data = dump(game);
  if (!data[`sadie.local.${game}`]) throw new Error("nothing to back up");
  localStorage.setItem(BACKUP_KEY, JSON.stringify({ game, takenAt: new Date().toISOString(), data }));
  if (!same(read(BACKUP_KEY).data, data)) throw new Error("backup didn't match");
  return read(BACKUP_KEY);
}

/** Put everything back exactly as it was, and switch the reset off. */
export function restore(game) {
  const b = read(BACKUP_KEY);
  if (!b || b.game !== game) throw new Error("no backup for this game");
  for (const k of Object.keys(dump(game))) localStorage.removeItem(k);
  for (const [k, v] of Object.entries(b.data)) localStorage.setItem(k, v);
  localStorage.setItem(RESET_KEY, JSON.stringify({ mode: "off", testers: {} }));
  if (!same(dump(game), b.data)) throw new Error("restore didn't match the backup");
}

/** Pick a reset. Always backs up first. */
export function setReset(game, mode, testers) {
  if (mode !== "off") backup(game);
  localStorage.setItem(RESET_KEY, JSON.stringify({ mode, testers }));
}

export function loadSquad(cfg, game) {
  for (const k of Object.keys(dump(game))) localStorage.removeItem(k);
  const joinedAt = Date.parse("2026-12-14T09:00:00+13:00"), all = {};
  const mk = (id, name, color, nDays, steps, game_) => {
    const p = { name, color, days: {}, proof: {}, joinedAt };
    for (let i = 0; i < nDays; i++) { const d = R.addDays("2027-01-02", -i); p.days[d] = steps + i * 137; p.proof[d] = true; localStorage.setItem(`sadie.local.${game}.proof.${id}.${d}`, JSON.stringify({ steps: p.days[d], img: "data:image/gif;base64,R0lGODlhAQABAAAAACw=" })); }
    if (game_) p.game = game_;
    all[id] = p;
  };
  mk("g-sam@gmail.com", "Sam", "#6fc3e8", 6, 11000, 22);
  mk("g-alex@gmail.com", "Alex", "#7ccf9a", 4, 9000, 0);
  mk("p-rua", "Rua", "#ff8fb8", 5, 12500, 31);
  mk("p-tess", "Tess (tester)", "#f2c94c", 3, 4000, 50);
  mk("p-toby", "Toby (tester)", "#9b8cff", 0, 0, 0);
  localStorage.setItem(`sadie.local.${game}`, JSON.stringify(all));
  localStorage.setItem("sadie.demo.google", "sam@gmail.com");
  localStorage.setItem("sadie.demoFriends", "0");
  localStorage.setItem(RESET_KEY, JSON.stringify({ mode: "off", testers: { "p-tess": "tester", "p-toby": "tester" } }));
  localStorage.removeItem(BACKUP_KEY);
}

const at = (cfg, secs) => { const d = new Date(+new Date(cfg.reset.at) + secs * 1000); return `?now=${d.toISOString()}`; };

export function resetPanel(cfg, game, players, now) {
  const r = demoReset(cfg), b = read(BACKUP_KEY), on = (m) => (r.mode === m ? " btn-pink" : "");
  const gone = players.filter((p) => R.clearedBy(cfg.reset, p));
  return `<div class="card px"><h2>🧹 DAY 1 RESET (DEMO)</h2>
    <p class="small" style="margin-top:0">Made-up players on this device only. Pretend time: <b>${now.toLocaleString("en-NZ", { timeZone: cfg.timeZone, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</b> NZ.</p>
    <button class="btn btn-block" data-r="squad">1. LOAD THE MADE-UP SQUAD</button>
    <p class="small"><b>2. Who's a tester?</b></p>
    ${players.map((p) => `<label class="small row"><input type="checkbox" data-tester="${p.id}" ${r.testers?.[p.id] ? "checked" : ""}/> ${p.name.replace(/[<&]/g, "")}</label>`).join("") || '<p class="small muted">No players yet.</p>'}
    <p class="small"><b>3. Pick a reset</b> (backs up first)</p>
    <div class="row wrap"><button class="btn${on("off")}" data-r="off">OFF</button><button class="btn${on("testers")}" data-r="testers">TESTERS ONLY</button><button class="btn${on("all")}" data-r="all">EVERYONE</button></div>
    <p class="small muted">${r.mode === "off" ? "No reset set." : `Clears ${gone.length} of ${players.length} spots at ${R.resetText(cfg)}: ${gone.map((p) => p.name.replace(/[<&]/g, "")).join(", ") || "nobody"}.`}</p>
    <p class="small"><b>4. Jump in time</b></p>
    <div class="row wrap"><a class="btn" href="${at(cfg, -15)}">15 SECONDS BEFORE</a><a class="btn" href="${at(cfg, 60)}">12:01 AM SUNDAY</a><a class="btn" href="${at(cfg, 86460)}">12:01 AM MONDAY</a><a class="btn" href="./">TODAY</a></div>
    <p class="small"><b>5. Changed your mind?</b></p>
    <button class="btn btn-block" data-r="restore" ${b ? "" : "disabled"}>RESTORE THE BACKUP</button>
    <p class="small muted">${b ? `Backup: ${Object.keys(b.data).length - 1} screenshots, ${Object.keys(JSON.parse(b.data[`sadie.local.${game}`])).length} players.` : "No backup yet."}</p></div>`;
}

export function wireReset(el, cfg, game, toast) {
  el.querySelectorAll("[data-r]").forEach((b) => (b.onclick = () => {
    const testers = Object.fromEntries([...el.querySelectorAll("[data-tester]:checked")].map((x) => [x.dataset.tester, "tester"]));
    try {
      if (b.dataset.r === "squad") loadSquad(cfg, game);
      else if (b.dataset.r === "restore") restore(game);
      else setReset(game, b.dataset.r, testers);
      location.reload();
    } catch (err) { console.error(err); toast(`Stopped, nothing changed: ${err.message}`); }
  }));
}
