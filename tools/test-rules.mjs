// node tools/test-rules.mjs — sanity checks for the survival rules
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const R = await import(pathToFileURL(resolve("js/rules.js")).href);

const cfg = { goal: 10000, buyIn: 25, startDate: "2027-01-01", graceHour: 12, proofRequired: false };
const at = (s) => new Date(s);

// before start
assert.equal(R.lastClosedDay(cfg, at("2026-12-31T20:00")), null);
// grace period: Jan 1 closes Jan 2 at noon
assert.equal(R.lastClosedDay(cfg, at("2027-01-02T11:00")), null);
assert.equal(R.lastClosedDay(cfg, at("2027-01-02T12:00")), "2027-01-01");
assert.equal(R.lastClosedDay(cfg, at("2027-01-05T09:00")), "2027-01-03");
assert.equal(R.isOpen(cfg, "2027-01-03", at("2027-01-04T11:00")), true);
assert.equal(R.isOpen(cfg, "2027-01-03", at("2027-01-04T13:00")), false);
assert.equal(R.isOpen(cfg, "2027-01-05", at("2027-01-04T13:00")), false); // future

const amy = { id: "a", name: "Amy", days: { "2027-01-01": 12000, "2027-01-02": 10000, "2027-01-03": 15000 } };
const bo = { id: "b", name: "Bo", days: { "2027-01-01": 11000, "2027-01-02": 9999 } };
const cy = { id: "c", name: "Cy", days: { "2027-01-01": 10500, "2027-01-02": 10200, "2027-01-03": 8000 } };
const now = at("2027-01-04T13:00"); // Jan 3 closed

assert.deepEqual(R.playerStatus(cfg, amy, now), { out: false });
assert.equal(R.playerStatus(cfg, bo, now).day, "2027-01-02");
assert.equal(R.playerStatus(cfg, cy, now).dayNum, 3);

let g = R.gameSummary(cfg, [amy, bo, cy], now);
assert.equal(g.pot, 75);
assert.equal(g.alive.length, 1);
assert.deepEqual(g.champions.map((p) => p.id), ["a"]);

// everyone out on the same day → most steps that day wins
const amy2 = { ...amy, days: { ...amy.days, "2027-01-03": 9000 } };
g = R.gameSummary(cfg, [amy2, bo, cy], now);
assert.deepEqual(g.champions.map((p) => p.id), ["a"]);
// exact tie → split
const cy2 = { ...cy, days: { ...cy.days, "2027-01-03": 9000 } };
g = R.gameSummary(cfg, [amy2, bo, cy2], now);
assert.deepEqual(g.champions.map((p) => p.id).sort(), ["a", "c"]);
// still going
g = R.gameSummary(cfg, [amy, bo, { ...cy, days: { ...cy.days, "2027-01-03": 10000 } }], now);
assert.equal(g.over, false);
assert.equal(g.alive.length, 2);

// streaks
assert.equal(R.currentStreak(amy, 10000, "2027-01-04"), 3);
assert.equal(R.bestStreak(bo, 10000), 1);
assert.equal(R.totalSteps(amy), 37000);

console.log("✓ all rules tests passed");

// practice streaks don't carry into the challenge
const p = { days: { "2026-12-30": 12000, "2026-12-31": 12000, "2027-01-01": 12000 } };
assert.equal(R.currentStreak(p, 10000, "2027-01-01"), 3);
assert.equal(R.currentStreak(p, 10000, "2027-01-01", "2027-01-01"), 1);
assert.equal(R.bestStreak(p, 10000, "2027-01-01"), 1);
// names that look the same to a person
for (const n of ["weasel", " Weasel ", "WEASEL!!"]) assert.equal(R.nameKey(n), "weasel");
assert.notEqual(R.nameKey("AJ666"), R.nameKey("AJ!!!!!!"));
assert.notEqual(R.nameKey("🐟"), R.nameKey("🐾"));
// screenshots: a typed challenge day doesn't count
const strict = { ...cfg, proofRequired: true };
assert.equal(R.playerStatus(strict, { id: "x", days: { "2027-01-01": 12000 } }, at("2027-01-02T13:00")).noProof, true);
assert.equal(R.playerStatus(strict, { id: "x", days: { "2027-01-01": 12000 }, proof: { "2027-01-01": true } }, at("2027-01-02T13:00")).out, false);
console.log("streak, name & screenshot rules OK");

// sign-ups close at midnight NZ time (the real config), whatever zone this runs in; day 1's log deadline doesn't move
const { CONFIG } = await import(pathToFileURL(resolve("js/config.js")).href);
assert.equal(R.registrationOpen(CONFIG, at("2027-01-03T23:59:59+13:00")), true);
assert.equal(R.registrationOpen(CONFIG, at("2027-01-04T00:00:00+13:00")), false);
assert.equal(R.registrationOpen(CONFIG, at("2027-01-04T00:01:00+13:00")), false);
assert.equal(R.signupsCloseText(CONFIG), "midnight on Sunday 3 January (NZ time)");
assert.equal(R.isOpen(CONFIG, "2027-01-03", at("2027-01-04T11:59")), true);
assert.equal(R.isOpen(CONFIG, "2027-01-03", at("2027-01-04T12:00")), false);
// combining spots: at most 8 new days per save, ending with everything
const { mergeSteps } = await import(pathToFileURL(resolve("js/store.js")).href);
const many = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [R.addDays("2027-01-03", i), 10000 + i]));
const saves = mergeSteps({ days: { "2027-01-03": 1 } }, { name: "x", days: many });
let seen = 1;
for (const s of saves) { const n = Object.keys(s.days).length; assert.ok(n - seen <= 8 && n > seen); seen = n; }
assert.deepEqual(saves.at(-1).days, many);
assert.equal(mergeSteps(undefined, { days: {} }).length, 1);
console.log("sign-up cutoff & combining OK");

// day 1 reset: exact NZ midnight, both kinds, and joining again
const old = { id: "a", name: "A", joinedAt: Date.parse("2026-12-14T09:00:00+13:00") }, late = { id: "b", name: "B", joinedAt: Date.parse("2027-01-02T23:59:59+13:00") };
const T0 = at("2027-01-02T23:59:59+13:00"), T1 = at("2027-01-03T00:00:00+13:00");
const withReset = (mode, testers = {}) => ({ ...CONFIG, reset: { ...CONFIG.reset, mode, testers } });
const left = (c, t) => [old, late].filter((p) => !R.isCleared(c, p, t)).map((p) => p.id).join("");
assert.equal(CONFIG.reset.mode, "all", "decided 25 Dec 2026: everyone starts fresh");
assert.equal(left(CONFIG, T0), "ab");
assert.equal(left(CONFIG, T1), "");
assert.equal(left(withReset("off"), T1), "ab");
assert.equal(left(withReset("all"), T0), "ab");
assert.equal(left(withReset("all"), T1), "");
assert.equal(left(withReset("testers", { b: "tester" }), T0), "ab");
assert.equal(left(withReset("testers", { b: "tester" }), T1), "a");
assert.equal(left(withReset("tester"), T1), "ab", "a typo in mode clears nobody");
assert.equal(R.isCleared(withReset("all"), { ...old, joinedAt: +T1 }, T1), false);
const spare = Object.keys(CONFIG.removed)[0];
assert.equal(R.isRemoved(withReset("all"), spare, T0), true);
assert.equal(R.isRemoved(withReset("all"), spare, T1), false);
assert.equal(R.isRemoved(withReset("testers"), spare, T1), true);
assert.equal(R.resetText(CONFIG).toLowerCase(), "12:00 am on sunday 3 january (nz time)");
// knocked out in practice: still out just before, fresh after joining again, unless there's no full reset
const ja = { id: Object.keys(CONFIG.knockedOut)[0], name: "Ja", days: {}, proof: {}, joinedAt: +T1 };
assert.equal(R.playerStatus(CONFIG, ja, T0).knocked, true);
assert.equal(R.playerStatus(CONFIG, ja, T1).out, false);
assert.equal(R.playerStatus(withReset("off"), ja, T1).knocked, true);
assert.equal(R.playerStatus(CONFIG, ja, at("2027-01-04T13:00")).day, "2027-01-03", "missing day 1 for real still counts");
console.log("day 1 reset OK");
