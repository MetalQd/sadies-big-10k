// Data layer. Two interchangeable backends:
//  - Local (demo): everything in localStorage on this device.
//  - Firebase: shared Firestore leaderboard (free Spark plan), anonymous sign-in.
// Interface: { mode, uid, watchPlayers(cb), saveProfile({name,color}), setSteps(date, n, hasProof),
//             saveProof(date, steps, dataUrl), getProof(uid, date), setGameBest(n), leave() }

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
  };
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

  const user = await new Promise((resolve, reject) => {
    const stop = authMod.onAuthStateChanged(auth, (u) => { if (u) { stop(); resolve(u); } });
    authMod.signInAnonymously(auth).catch(reject);
  });

  const uid = user.uid;
  const players = fs.collection(db, "challenges", challengeId, "players");
  const me = fs.doc(players, uid);
  const proofs = fs.collection(db, "challenges", challengeId, "proofs");
  const stamp = () => ({ updatedAt: fs.serverTimestamp() });
  let joined = false;

  return {
    mode: "online",
    uid,
    watchPlayers(cb) {
      return fs.onSnapshot(players, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        (err) => console.error("leaderboard listener", err));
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
