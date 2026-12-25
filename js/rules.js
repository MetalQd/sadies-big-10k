// Survival rules — pure functions, no DOM. (Tested by tools/test-rules.mjs)

export function dateKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function parseKey(key) { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d); }
export function addDays(key, n) { const d = parseKey(key); d.setDate(d.getDate() + n); return dateKey(d); }
export function daysBetween(a, b) { return Math.round((parseKey(b) - parseKey(a)) / 86400000); }

/** When a day's logging window closes: the next day at graceHour. */
export function closeTime(key, graceHour) {
  const d = parseKey(key); d.setDate(d.getDate() + 1); d.setHours(graceHour, 0, 0, 0); return d;
}

/** The most recent challenge day whose logging window has closed, or null. */
export function lastClosedDay(cfg, now = new Date()) {
  let k = dateKey(now);
  // at most 2 days back is ever needed (grace < 24h)
  for (let i = 0; i < 3; i++) {
    if (now >= closeTime(k, cfg.graceHour)) return daysBetween(cfg.startDate, k) >= 0 ? k : null;
    k = addDays(k, -1);
  }
  return null;
}

/** Challenge day number for a date (1-based), may be <= 0 before the start. */
export function dayNumber(cfg, key) { return daysBetween(cfg.startDate, key) + 1; }

/** Is a given day still editable right now? */
export function isOpen(cfg, key, now = new Date()) {
  return now < closeTime(key, cfg.graceHour) && key <= dateKey(now);
}

/** Joining is open until cfg.signupsClose: one exact moment, whatever time zone the phone is in. */
export function registrationOpen(cfg, now = new Date()) {
  return now < new Date(cfg.signupsClose);
}

/** That moment in words, always in the game's time zone, e.g. "midnight on Sunday 3 January (NZ time)". */
export function signupsCloseText(cfg) {
  const t = new Date(cfg.signupsClose), timeZone = cfg.timeZone;
  const midnight = t.toLocaleTimeString("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" }) === "00:00";
  // midnight belongs to the night before, so nobody reads it as the end of the 4th
  const day = new Date(t - (midnight ? 60000 : 0)).toLocaleDateString("en-NZ", { timeZone, weekday: "long", day: "numeric", month: "long" }).replace(",", "");
  return `${midnight ? "midnight" : t.toLocaleTimeString("en-NZ", { timeZone, hour: "numeric", minute: "2-digit" })} on ${day} (NZ time)`;
}

/** Does this reset cover this spot? Only spots made before it: joining again makes a new one. */
export function clearedBy(reset, player) {
  if (!reset || !["all", "testers"].includes(reset.mode)) return false;
  return (reset.mode === "all" || !!reset.testers?.[player.id]) && (player.joinedAt || 0) < +new Date(reset.at);
}
const resetDone = (cfg, now) => !!cfg.reset && now >= new Date(cfg.reset.at);

/** Has this spot been cleared by the day 1 reset? */
export function isCleared(cfg, player, now = new Date()) { return resetDone(cfg, now) && clearedBy(cfg.reset, player); }

/** Spare spots taken out by hand. A full reset ends that too, so its owner can join again. */
export function isRemoved(cfg, id, now = new Date()) {
  return !!cfg.removed?.[id] && !(cfg.reset?.mode === "all" && resetDone(cfg, now));
}

/** Knocked out by hand? A full reset ends that too, so a practice knock-out doesn't follow anyone into the real game. */
export function isKnocked(cfg, id, now = new Date()) {
  return !!cfg.knockedOut?.[id] && !(cfg.reset?.mode === "all" && resetDone(cfg, now));
}

/** When the reset happens, in words, e.g. "12:00 am on Sunday 3 January (NZ time)". */
export function resetText(cfg) {
  const t = new Date(cfg.reset.at), timeZone = cfg.timeZone;
  return `${t.toLocaleTimeString("en-NZ", { timeZone, hour: "numeric", minute: "2-digit" })} on ${t.toLocaleDateString("en-NZ", { timeZone, weekday: "long", day: "numeric", month: "long" }).replace(",", "")} (NZ time)`;
}

/** Challenge days (day 1 on) only count with a screenshot, unless config says proofRequired: false. */
export function needsProof(cfg, key) { return cfg.proofRequired !== false && key >= cfg.startDate; }

/** Days that can only be LOGGED with a screenshot: every challenge day, plus practice days from screenshotsFrom. */
export function shotOnly(cfg, key) {
  return needsProof(cfg, key) || (cfg.proofRequired !== false && !!cfg.screenshotsFrom && key >= cfg.screenshotsFrom);
}

/** Steps that count for a day: a challenge day with no screenshot counts as 0. */
export function countedSteps(cfg, player, key) {
  const n = player.days?.[key] || 0;
  return needsProof(cfg, key) && !player.proof?.[key] ? 0 : n;
}

/** For one player: { out: false } or { out: true, day, dayNum, steps, noProof } */
export function playerStatus(cfg, player, now = new Date()) {
  // knocked out by the referee (config.knockedOut): out no matter what
  if (isKnocked(cfg, player.id, now)) return { out: true, knocked: true, day: null, dayNum: 0, steps: 0 };
  const last = lastClosedDay(cfg, now);
  if (!last) return { out: false };
  for (let k = cfg.startDate; k <= last; k = addDays(k, 1)) {
    const steps = player.days?.[k] || 0;
    if (countedSteps(cfg, player, k) < cfg.goal) return { out: true, day: k, dayNum: dayNumber(cfg, k), steps, noProof: steps >= cfg.goal };
  }
  return { out: false };
}

/**
 * Whole-game summary.
 * Champion rules: last player standing wins. If every remaining player is knocked out
 * on the same day, whoever walked the most that day wins (exact ties split the pot).
 */
export function gameSummary(cfg, players, now = new Date()) {
  const entrants = players.filter((p) => p.name);
  const statuses = new Map(entrants.map((p) => [p.id, playerStatus(cfg, p, now)]));
  const alive = entrants.filter((p) => !statuses.get(p.id).out);
  const pot = entrants.length * cfg.buyIn;
  const started = dateKey(now) >= cfg.startDate;
  const last = lastClosedDay(cfg, now);
  let champions = [];
  if (last && entrants.length >= 2) {
    if (alive.length === 1) champions = alive;
    else if (alive.length === 0) {
      // referee knock-outs (no day) can never be finalists
      const lastOut = entrants.map((p) => statuses.get(p.id).day).filter(Boolean).sort().at(-1);
      const finalists = lastOut ? entrants.filter((p) => statuses.get(p.id).day === lastOut) : [];
      const top = Math.max(...finalists.map((p) => countedSteps(cfg, p, lastOut)));
      champions = finalists.filter((p) => countedSteps(cfg, p, lastOut) === top);
    }
  }
  return { entrants, alive, statuses, pot, started, lastClosed: last, champions, over: champions.length > 0 };
}

/** Streaks can start from a date (fromKey), so practice days don't count once the challenge is on. */
export function currentStreak(player, goal, today, fromKey = null) {
  let k = today;
  if ((player.days?.[k] || 0) < goal) k = addDays(k, -1);
  let n = 0;
  while ((player.days?.[k] || 0) >= goal && (!fromKey || k >= fromKey)) { n++; k = addDays(k, -1); }
  return n;
}

export function bestStreak(player, goal, fromKey = null) {
  const keys = Object.keys(player.days || {}).filter((k) => player.days[k] >= goal && (!fromKey || k >= fromKey)).sort();
  let best = 0, run = 0, prev = null;
  for (const k of keys) { run = prev && addDays(prev, 1) === k ? run + 1 : 1; best = Math.max(best, run); prev = k; }
  return best;
}

/** Names that look the same to a person: "Weasel", "weasel ", "WEASEL!!" all match. */
export function nameKey(name) {
  const s = String(name || "").normalize("NFKC").toLowerCase();
  return s.replace(/[^\p{L}\p{N}]/gu, "") || s.trim();
}

export function totalSteps(player, fromKey = null) {
  return Object.entries(player.days || {}).reduce((s, [k, v]) => (!fromKey || k >= fromKey ? s + (v || 0) : s), 0);
}
