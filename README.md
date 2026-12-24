# 🐾 Sade's Big 10K Step Challenge

Walk **10,000 steps every day**. Miss one and you're out. Everyone puts in **$25** — **last one standing wins the pot.**
Refereed by Sade, a chocolate Burmese cat.

- 100% free: GitHub Pages (hosting) + Firebase Spark plan (shared leaderboard) — no credit card
- Installs like an app from Chrome (Android) or Safari (iPhone) — no app store
- 📸 Reads steps from a screenshot of Samsung Health / Apple Health / Google Fit, and saves it as proof
- 3D pixel-art Sade intro movie, Sade who hangs out in the corner, and the **Snack Attack** mini game

---

## 1. Put it online (GitHub Pages, free)

1. Create a free account at github.com and make a new **public** repository, e.g. `sadie-10k`.
2. Upload everything in this folder (drag & drop on the repo page works, or use git).
3. In the repo: **Settings → Pages → Source: Deploy from a branch → `main` / root → Save**.
4. After a minute your app is live at `https://YOUR-USERNAME.github.io/sadie-10k/`.

At this point it runs in **demo mode** (data stays on each phone). Do step 2 so friends share one leaderboard.

## 2. Turn on the shared leaderboard (Firebase, free)

1. Go to https://console.firebase.google.com → **Add project** (you can turn off Google Analytics).
2. **Build → Authentication → Get started → Sign-in method → Anonymous → Enable.**
   (Nobody needs a password; each phone gets an anonymous ID.)
3. **Build → Firestore Database → Create database** → pick a location near you → *production mode*.
4. Firestore → **Rules** tab → paste the contents of [`firestore.rules`](firestore.rules) → **Publish**.
5. Project settings (⚙️) → **Your apps → Web (`</>`)** → register an app → copy the `firebaseConfig` values.
6. Paste them into [`js/config.js`](js/config.js):
   ```js
   firebase: {
     apiKey: "AIza...",
     authDomain: "your-project.firebaseapp.com",
     projectId: "your-project",
     appId: "1:...:web:...",
   },
   ```
7. Authentication → **Settings → Authorized domains → Add** `YOUR-USERNAME.github.io`.
8. Upload the changed `config.js` to GitHub. The badge in the top-right switches from **DEMO** to **● ONLINE**.

> The Firebase web config isn't a secret — it's meant to live in the page. The security rules are what stop
> anyone editing someone else's steps.

## 3. Set the rules for your group

Edit [`js/config.js`](js/config.js):

| Setting | What it does |
|---|---|
| `startDate` | Day 1 (`"2027-01-01"`). |
| `signupsClose` / `timeZone` | The exact moment joining closes (`"2027-01-04T00:00:00+13:00"` = midnight NZ time) and the zone it's shown in. Signing in still works after. |
| `goal` | Steps per day (10000) |
| `buyIn` / `currency` | $25 → pot = buy-in × players |
| `graceHour` | Hour the *next* day a day locks (12 = noon). Gives people time to log last night's steps. |
| `challengeId` | Group name. Links with `?c=something-else` run a separate game. |

**How a winner is decided:** last player still standing. If everyone left gets knocked out on the same day, whoever
walked the most that day wins; an exact tie splits the pot. The app tracks the pot — it doesn't touch any money.

## 4. Getting steps from phones

Phones don't let websites read health data (Samsung Health, Apple Health and Health Connect only talk to
native apps, and Samsung's API needs partner approval), so the app uses screenshots instead:

- **Samsung Health / any Android:** install the app, screenshot your steps → **Share → Sade's Big 10K**.
  Sade reads the number and saves the screenshot as proof.
- **iPhone:** screenshot the Health app → in the app tap **📸 READ FROM SCREENSHOT**.
- Or just type the number in. Friends can tap anyone on the Squad board and check their 📸 proofs.

## Handy things

- **Preview any date (local testing only):** run it locally and add `?now=2027-01-06T10:00` to the URL to see day 6.
- **Change Sade's photos:** drop images in `/images` and list them in `sadiePhotos` in `js/config.js`.
- **Change the icon:** edit the pixel map in `js/sprite.js`, then run `node tools/make-icons.mjs`.
- **Run locally:** `node tools/serve.mjs` → http://localhost:8080
- **Test the rules logic:** `node tools/test-rules.mjs`
- After uploading changes, bump `VERSION` in `sw.js` so installed apps pick them up quickly.
