// Data layer. Two interchangeable backends:
//  - Local (demo): everything in localStorage on this device.
//  - Firebase: shared Firestore leaderboard (free Spark plan), anonymous sign-in.
// Interface: { mode, uid, watchPlayers(cb), saveProfile({name,color}), setSteps(date, n, hasProof),
//             saveProof(date, steps, dataUrl), getProof(uid, date), setGameBest(n), leave(),
//             account() -> {google, email} | null, useGoogle({ hasSpot, confirmSwitch }) }

const FB_VERSION = "11.0.2";

export async function createStore(config, challengeId) {
  if (config.firebase && config.firebase.apiKey) {
    try {
      return await createFirebaseStore(config.firebase, challengeId);
    } catch (err) {
      console.error("Firebase failed, falling back to demo mode", err);
      const s = createLocalStore(challengeId);
      s.error = err;
      return s;
    }
  }
  return createLocalStore(challengeId);
}

function createLocalStore(challengeId) {
  const key = `sadie.local.${challengeId}`;
  const uid = "me";
  const listeners = new Set();
  const load = () => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
  const emit = () => { const all = load(); const list = Object.entries(all).map(([id, p]) => ({ id, ...p })); listeners.forEach((cb) => cb(list)); };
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
    account() { return null; },
    async useGoogle() { return { result: "demo" }; },
    async joinWithGoogle(p) { await this.saveProfile(p); return { result: "joined" }; },
    async signInWithGoogle() { return { result: "demo" }; },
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

async function createFirebaseStore(fbConfig, challengeId) {
  const base = `https://www.gstatic.com/firebasejs/${FB_VERSION}`;
  const [{ initializeApp }, authMod, fs] = await Promise.all([
    import(`${base}/firebase-app.js`),
    import(`${base}/firebase-auth.js`),
    import(`${base}/firebase-firestore.js`),
  ]);
  const app = initializeApp(fbConfig);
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
      const theirs = (await fs.getDoc(theirRef)).data();
      await fs.setDoc(theirRef, mergeSpots(theirs, mine));
      for (const p of myProofs) {
        const ref = fs.doc(proofs, `${newUser.uid}_${p.date}`);
        if (!(await fs.getDoc(ref)).exists()) await fs.setDoc(ref, { ...p, uid: newUser.uid });
      }
      return { result: "switched" };
    }
  }

  return {
    mode: "online",
    uid,
    account() { const u = auth.currentUser; return { google: !!u && !u.isAnonymous, email: u?.email || "" }; },
    useGoogle,
    watchPlayers(cb) {
      return fs.onSnapshot(players, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        (err) => console.error("leaderboard listener", err));
    },
    // Join = sign in with Google + create your spot. If that Google account already has a spot
    // (joined on another browser/phone), you just get it back — so nobody can double up.
    // NB: the popup must be the FIRST await, straight from the tap, or Safari blocks it.
    async joinWithGoogle({ name, color }) {
      if (auth.currentUser.isAnonymous) await authMod.signInWithPopup(auth, google());
      const ref = fs.doc(players, auth.currentUser.uid);
      if ((await fs.getDoc(ref)).exists()) return { result: "welcome-back" };
      await fs.setDoc(ref, { name, color, days: {}, proof: {}, joinedAt: Date.now(), ...stamp() });
      return { result: "joined" };
    },
    async signInWithGoogle() {
      await authMod.signInWithPopup(auth, google());
      const exists = (await fs.getDoc(fs.doc(players, auth.currentUser.uid))).exists();
      return { result: exists ? "welcome-back" : "no-spot" };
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
