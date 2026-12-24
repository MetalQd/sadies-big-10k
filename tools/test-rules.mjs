// node tools/test-rules.mjs — sanity checks for the survival rules
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const R = await import(pathToFileURL(resolve("js/rules.js")).href);

const cfg = { goal: 10000, buyIn: 25, startDate: "2027-01-01", graceHour: 12, proofRequired: false };
const at = (s) => new Date(s);

// before start
assert.equal(R.lastClosedDay(cfg, at("2026-12-31T20:00")), null);
assert.equal(R.registrationOpen(cfg, at("2027-01-02T11:59")), true);
assert.equal(R.registrationOpen(cfg, at("2027-01-02T12:00")), false);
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
