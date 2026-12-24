// Data layer. Two interchangeable backends:
//  - Local (demo): everything in localStorage on this device.
//  - Firebase: shared Firestore leaderboard (free Spark plan), anonymous sign-in.
// Interface: { mode, uid, watchPlayers(cb), saveProfile({name,color}), setSteps(date, n, hasProof),
//             saveProof(date, steps, dataUrl), getProof(uid, date), setGameBest(n), leave(),
//             account() -> {google, email}, continueWithGoogle(), createSpot({name,color}), useGoogle({ hasSpot, confirmSwitch }) }

import { isCleared } from "./rules.js";

const FB_VERSION = "11.0.2";

export async function createStore(config, challengeId) {
  if (config.firebase && config.firebase.apiKey) {
    try {
      return await createFirebaseStore(config, challengeId);
    } catch (err) {
      // Never swap in a pretend game here: someone could "join" on their own phone only and not know.
      console.error("Couldn't connect to Firebase", err);
      return { mode: "offline", uid: null, error: err, account: () => ({ google: false, email: "" }), watchPlayers: () => () => {} };
    }
  }
  return createLocalStore(config, challengeId);
}

function createLocalStore(config, challengeId) {
  const key = `sadie.local.${challengeId}`;
  // Pretend Google, so the whole sign-up can be tried without a real account. "me" = not signed in
  // (and a spot saved under "me" acts like the old spots made before Google was required).
  const gKey = "sadie.demo.google";
  const email = () => localStorage.getItem(gKey) || "";
  const uidNow = () => (email() ? `g-${email()}` : "me");
  const uid = uidNow();
  const pick = () => new Promise((res, rej) => {
    const d = document.createElement("div");
    d.className = "modal-back";
    d.innerHTML = `<div class="modal px" role="dialog"><h2 class="h2">PRETEND GOOGLE</h2><p class="small">Demo only. On the real site this is Google's own window.</p>
      ${["sam@gmail.com", "sam.work@gmail.com", "alex@gmail.com"].map((e) => `<button class="btn btn-block" data-g="${e}">${e}</button>`).join("")}
      <button class="btn btn-ghost btn-block" data-g="">close the window</button></div>`;
    d.onclick = (e) => { const g = e.target.dataset?.g; if (g === undefined) return; d.remove(); g ? res(g) : rej({ code: "auth/popup-closed-by-user" }); };
    document.body.appendChild(d);
  });
  const listeners = new Set();
  const load = () => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
  const emit = () => { const all = load(); const list = Object.entries(all).map(([id, p]) => ({ id, ...p })); listeners.forEach((cb) => cb(list, true)); };
  const mutate = (fn) => {
    const all = load();
    all[uid] = all[uid] || { name: "", color: "#ff8fb8", days: {} };
    fn(all[uid]);
    localStorage.setItem(key, JSON.stringify(all));
    emit();
  };
  return {
    mode: "demo",
    uid,
    watchPlayers(cb) { listeners.add(cb); queueMicrotask(emit); return () => listeners.delete(cb); },
    async saveProfile({ name, color }) { mutate((p) => { p.name = name; p.color = color; p.joinedAt ??= Date.now(); }); },
    async setSteps(date, n, hasProof = false) {
      mutate((p) => {
        p.days = p.days || {}; p.days[date] = n;
        p.proof = p.proof || {}; if (hasProof) p.proof[date] = true; else delete p.proof[date];
      });
    },
    async saveProof(date, steps, img) {
      try { localStorage.setItem(`${key}.proof.${uid}.${date}`, JSON.stringify({ steps, img })); }
      catch { /* storage full — proof is a nice-to-have in demo mode */ }
    },
    async getProof(id, date) {
      try { return JSON.parse(localStorage.getItem(`${key}.proof.${id}.${date}`)); } catch { return null; }
    },
    async setGameBest(n) { mutate((p) => { p.game = Math.max(p.game || 0, n); }); },
    async leave() { const all = load(); delete all[uid]; localStorage.setItem(key, JSON.stringify(all)); emit(); },
    account() { return { google: !!email(), email: email() }; },
    async continueWithGoogle(now = () => new Date()) {
      localStorage.setItem(gKey, await pick());
      const p = load()[uidNow()];
      return { result: p && !isCleared(config, { ...p, id: uidNow() }, now()) ? "welcome-back" : "no-spot" };
    },
    async createSpot({ name, color, now = new Date() }) {
      const all = load();
      if (all[uid] && !isCleared(config, { ...all[uid], id: uid }, now)) return { result: "welcome-back" };
      all[uid] = { name, color, days: {}, proof: {}, joinedAt: +now };
      localStorage.setItem(key, JSON.stringify(all));
      emit();
      return { result: "joined" };
    },
    async useGoogle({ confirmSwitch } = {}) {
      const g = await pick(), id = `g-${g}`;
      if (load()[id] && !(await confirmSwitch?.())) return { result: "cancelled" };
      const all = load();
      all[id] = mergeSpots(all[id], all[uid]); delete all[uid];
      localStorage.setItem(key, JSON.stringify(all));
      localStorage.setItem(gKey, g);
      return { result: "switched" };
    },
    demoSignOut() { localStorage.removeItem(gKey); },
    demoOldSpot() {
      const all = load();
      all.me = { name: "Sam", color: "#6fc3e8", days: {}, proof: {}, joinedAt: Date.now() };
      localStorage.setItem(key, JSON.stringify(all));
      localStorage.removeItem(gKey);
    },
  };
}

// Combine two copies of one player's spot: best steps per day, any proof, best game score.
// The spot that already belonged to the Google account keeps its name & colour.
export function mergeSpots(keep, add) {
  if (!keep) return { ...add, days: { ...add.days }, proof: { ...add.proof } };
  const days = { ...(add.days || {}) };
  for (const [d, n] of Object.entries(keep.days || {})) days[d] = Math.max(n, days[d] || 0);
  const proof = { ...(add.proof || {}) };
  for (const [d, v] of Object.entries(keep.proof || {})) proof[d] = !!(v || proof[d]);
  const out = { name: keep.name, color: keep.color, days, proof, joinedAt: Math.min(keep.joinedAt || Infinity, add.joinedAt || Infinity) };
  if (!Number.isFinite(out.joinedAt)) delete out.joinedAt;
  const game = Math.max(keep.game || 0, add.game || 0); if (game) out.game = game;
  return out;
}

// The combined spot as a series of saves, each adding at most 8 new days (the most the database
// rules check in one save). The last one is the complete spot.
export function mergeSteps(theirs, merged) {
  const added = Object.keys(merged.days || {}).filter((d) => !(d in (theirs?.days || {}))).sort();
  const parts = [];
  for (let n = 8; n < added.length; n += 8) {
    const days = { ...merged.days };
    for (const d of added.slice(n)) delete days[d];
    parts.push({ ...merged, days });
  }
  return [...parts, merged];
}

async function createFirebaseStore(config, challengeId) {
  const base = `https://www.gstatic.com/firebasejs/${FB_VERSION}`;
  const [{ initializeApp }, authMod, fs] = await Promise.all([
    import(`${base}/firebase-app.js`),
    import(`${base}/firebase-auth.js`),
    import(`${base}/firebase-firestore.js`),
  ]);
  const app = initializeApp(config.firebase);
  const auth = authMod.getAuth(app);
  let db;
  try {
    db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache() });
  } catch {
    db = fs.getFirestore(app);
  }

  // Reuse whoever is already signed in on this browser (anonymous or Google); only make a new
  // anonymous login when there's nobody — otherwise we'd sign a Google user out on every visit.
  await auth.authStateReady();
  const user = auth.currentUser || (await authMod.signInAnonymously(auth)).user;

  const uid = user.uid;
  const players = fs.collection(db, "challenges", challengeId, "players");
  const me = fs.doc(players, uid);
  const proofs = fs.collection(db, "challenges", challengeId, "proofs");
  const stamp = () => ({ updatedAt: fs.serverTimestamp() });
  let joined = false;

  // Google keeps your spot across browsers & phones. Anonymous logins live in ONE browser only,
  // so opening the link in Chrome after joining in Samsung Internet looks like a brand-new player.
  // Linking keeps the same uid (so all your steps stay put); signing in elsewhere returns that uid.
  const google = () => { const p = new authMod.GoogleAuthProvider(); p.setCustomParameters({ prompt: "select_account" }); return p; };
  // NB: no awaits before the popup opens — Safari blocks popups that don't open straight from a tap.
  async function useGoogle({ hasSpot, confirmSwitch } = {}) {
    const cur = auth.currentUser;
    if (!cur.isAnonymous) return { result: "already" };
    if (!hasSpot) {                       // nothing to keep here: just become the Google user
      await authMod.signInWithPopup(auth, google());
      return { result: "switched" };
    }
    try {
      await authMod.linkWithPopup(cur, google());   // keep this spot, now saved to Google
      return { result: "linked" };
    } catch (err) {
      if (err.code !== "auth/credential-already-in-use") throw err;
      // This Google account is already used in another browser. Merge this spot into that one,
      // so nothing is lost whichever of the two has the steps.
      const cred = authMod.GoogleAuthProvider.credentialFromError(err);
      if (!cred || !(await confirmSwitch?.())) return { result: "cancelled" };
      const mine = (await fs.getDoc(me)).data();
      const myProofs = (await fs.getDocs(fs.query(proofs, fs.where("uid", "==", uid)))).docs.map((d) => d.data());
      await fs.deleteDoc(me);
      let newUser;
      try { newUser = (await authMod.signInWithCredential(auth, cred)).user; }
      catch (e) { await fs.setDoc(me, mine); throw e; }   // couldn't switch: put this spot back
      const theirRef = fs.doc(players, newUser.uid);
      let theirs = (await fs.getDoc(theirRef)).data();
      const cleared = theirs && isCleared(config, { ...theirs, id: newUser.uid });
      if (cleared) theirs = undefined;   // don't combine with a spot the reset cleared
      const merged = mergeSpots(theirs, mine);
      if (cleared) merged.joinedAt = Date.now();
      // Screenshots go first: the database refuses a challenge day whose screenshot isn't there yet.
      for (const p of myProofs) {
        const ref = fs.doc(proofs, `${newUser.uid}_${p.date}`);
        if (!(await fs.getDoc(ref)).exists()) await fs.setDoc(ref, { ...p, uid: newUser.uid });
      }
      for (const part of mergeSteps(theirs, merged)) await fs.setDoc(theirRef, part);
      return { result: "switched" };
    }
  }

  return {
    mode: "online",
    uid,
    account() { const u = auth.currentUser; return { google: !!u && !u.isAnonymous, email: u?.email || "" }; },
    useGoogle,
    // cb(list, synced): synced = the list came from the server, not just this phone's saved copy.
    // Until then we can't say someone has no spot.
    watchPlayers(cb) {
      let synced = false;
      return fs.onSnapshot(players, { includeMetadataChanges: true }, (snap) => {
        const was = synced;
        synced ||= !snap.metadata.fromCache;
        if (was !== synced || snap.docChanges().length) cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })), synced);
      }, (err) => console.error("leaderboard listener", err));
    },
    // Step 1 of joining AND the only way back in: sign in, then see if that account has a spot.
    // One Google account = one spot. It never creates one by itself.
    // NB: the popup must be the FIRST await, straight from the tap, or Safari blocks it.
    async continueWithGoogle(now = () => new Date()) {
      await authMod.signInWithPopup(auth, google());
      const snap = await fs.getDocFromServer(fs.doc(players, auth.currentUser.uid));
      return { result: snap.exists() && !isCleared(config, { ...snap.data(), id: snap.id }, now()) ? "welcome-back" : "no-spot" };
    },
    // Step 2, new players only.
    // Joining again after the day 1 reset replaces the cleared spot with a fresh one.
    async createSpot({ name, color, now = new Date() }) {
      if (auth.currentUser.isAnonymous) throw new Error("sign in with Google first");
      const ref = fs.doc(players, auth.currentUser.uid);
      const snap = await fs.getDocFromServer(ref);
      if (snap.exists() && !isCleared(config, { ...snap.data(), id: snap.id }, now)) return { result: "welcome-back" };
      await fs.setDoc(ref, { name, color, days: {}, proof: {}, joinedAt: +now, ...stamp() });
      return { result: "joined" };
    },
    async saveProfile({ name, color }) {
      if (!joined) {
        const snap = await fs.getDoc(me);
        joined = snap.exists();
        if (!joined) { await fs.setDoc(me, { name, color, days: {}, proof: {}, joinedAt: Date.now(), ...stamp() }); joined = true; return; }
      }
      return fs.setDoc(me, { name, color, ...stamp() }, { merge: true });
    },
    setSteps(date, n, hasProof = false) {
      return fs.setDoc(me, { days: { [date]: n }, proof: { [date]: !!hasProof }, ...stamp() }, { merge: true });
    },
    saveProof(date, steps, img) {
      return fs.setDoc(fs.doc(proofs, `${uid}_${date}`), { uid, date, steps, img, at: fs.serverTimestamp() });
    },
    async getProof(id, date) {
      const snap = await fs.getDoc(fs.doc(proofs, `${id}_${date}`));
      return snap.exists() ? snap.data() : null;
    },
    setGameBest(n) { return fs.setDoc(me, { game: n, ...stamp() }, { merge: true }); },
    leave() { return fs.deleteDoc(me); },
  };
}
