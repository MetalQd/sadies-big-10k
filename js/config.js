// ✿ Edit this file to set up your challenge ✿
export const CONFIG = {
  appName: "Sade's Big 10K Step Challenge",
  shortName: "Sade's Big 10K",

  // ── Survival rules ──────────────────────────────────────────────
  // Walk `goal` steps EVERY day from startDate. Miss one day and you're out.
  // Last one standing wins the pot (buyIn × number of players).
  goal: 10000,
  buyIn: 25,
  currency: "$",
  startDate: "2027-01-03", // YYYY-MM-DD — day 1 of the challenge.

  // Joining closes at this exact moment, everywhere in the world: midnight at the end of
  // Sunday 3 January in New Zealand (+13:00 = NZ summer time). Players can still sign in after it.
  // This is separate from graceHour below, which is the deadline for logging steps.
  signupsClose: "2027-01-04T00:00:00+13:00",
  timeZone: "Pacific/Auckland", // the zone the closing time is shown in

  // ── Day 1 reset ────────────────────────────────────────────────
  // At this moment, spots made before it stop existing for the app: off every board, out of the pot.
  // Nothing is deleted from the database, so mode "off" brings them back.
  //   mode "off"     = no reset
  //   mode "testers" = only the player ids listed in testers
  //   mode "all"     = everyone (they have to join again before signupsClose)
  // Anyone cleared can join again with the same Google account while sign-ups are open.
  reset: { mode: "all", at: "2027-01-03T00:00:00+13:00", testers: {} },

  // You have until this hour (24h clock) the NEXT day to log a day's steps.
  // e.g. 12 → Monday's steps must be in by Tuesday 12:00 noon.
  graceHour: 12,

  // Everyone who opens the same link shares one game.
  // A link with ?c=another-name starts a separate game.
  challengeId: "sadie-squad",

  // ── Sade stuff ────────────────────────────────────────────────
  sadiePhotos: [
    { src: "images/sadie-01.jpg", caption: "Bandana day on the big yellow bed" },
    { src: "images/sadie-02.jpg", caption: "Berry serious business" },
    { src: "images/sadie-03.jpg", caption: "Loudly announcing something important" },
    { src: "images/sadie-04.jpg", caption: "Tiny hat. Big attitude." },
    { src: "images/sadie-05.jpg", caption: "Guarding the raspberry stash" },
    { src: "images/sadie-06.jpg", caption: "Bestie selfie (she did not consent)" },
    { src: "images/sadie-07.jpg", caption: "Professional nap supervisor" },
  ],
  sadieFacts: [
    "Sade is a chocolate brown Burmese 🍫",
    "Her eyes are a spooky yellow-green 👀",
    "She wears a pink bell so you hear her coming 🔔",
    "Burmese cats are nicknamed 'bricks wrapped in silk' — she is very chonk 🧱",
    "She is the official referee. Her rulings are final. 🐾",
  ],

  // From day 1, steps only count when logged with a screenshot (there's $ on the line).
  proofRequired: true,
  // New logs need a screenshot from this date, so practice days get everyone used to it.
  // (Practice steps typed in earlier stay as they are.)
  screenshotsFrom: "2026-12-24",

  // ── Referee's decisions ────────────────────────────────────────
  // Players Sade has knocked out by hand (player id → note). They show as OUT with a
  // gravestone straight away, even before day 1, and can't win the pot.
  // A full reset (reset.mode "all") ends these too, so anyone knocked out in practice starts fresh.
  // (So a line added here after the reset does nothing until isKnocked in rules.js is changed.)
  knockedOut: {
    "wF5VayMI8fRHFehg6ngZGEPJhFY2": "Ja: asked to be killed (15 Dec 2026)",
  },

  // Spare spots taken out of the game completely: not on any board, not in the pot.
  // Nothing is deleted from the database, so removing a line here brings that spot back.
  removed: {
    "D7QFpDcYZJdvGvRnWhpbDDBTzCT2": "Weasel's spare spot (10,327 steps, last used 15 Dec 2026)",
    "Ctno8rZeO8TS2RMjYwW0vctdXnz2": "AJ!!!!!!'s spare spot (0 steps, joined 14 Dec 2026)",
  },

  // ── Shared online leaderboard ──────────────────────────────────
  // Paste your Firebase web config here (see README.md). Leave null for demo mode,
  // where data only lives on this one device.
  firebase: {
    apiKey: "AIzaSyCG72yN-pYYTPTmPbh-wMdwCO6WsDkcglQ",
    authDomain: "sadies-big-10k.firebaseapp.com",
    projectId: "sadies-big-10k",
    storageBucket: "sadies-big-10k.firebasestorage.app",
    messagingSenderId: "326048875256",
    appId: "1:326048875256:web:c4664cd8cc6c347270710d",
  },
};
