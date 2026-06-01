# StudyBuddy — Gamified Frontend for Obital

A gamified, Candy-Crush-style learning UI that integrates with the **Obital** FastAPI
backend. Built as a zero-build Progressive Web App (vanilla JS + ES modules) so it runs
instantly in Chrome with no bundler or `npm install` required.

> Designed against the *StudyBuddy PRD v1.0* (gamification, leaderboard, shop, streaks,
> AI chatbot, TTS, PWA) and the *Obital System Documentation* API contract.

---

## ✨ Features

Left-sidebar app shell with **one tab per feature** (poster IA), each tagged with a
delivery status (Done / In progress / Backend / Planned).

| Tab | What it does |
|-----|--------------|
| 🏠 **Dashboard** | Greeting, daily-goal ring, rank XP, stats, FAQ accordion, quick-jump tiles, theme toggle. |
| 🗺️ **Learn** | Winding Candy-Crush level map (sequential locking, stars, subject tabs) from `GET /lessons`. |
| 📚 **Library** | Browse & search the 25,702-doc Holy Grail catalog via `GET /docs` + `/docs/search`. |
| 🤖 **StudyBuddy AI** | RAG-grounded tutor as a full tab **and** floating widget — routed through the centralised client to Obital `POST /chat/sessions` + `/messages`. Library-context toggle, source citations, grounding tag, TTS. |
| 🧩 **Study Sets** | NotebookLM-style quiz/flashcard generation (`POST /api/study/generate`) with local fallback. |
| 📤 **Upload / Parse** | Drag-drop PDF/PNG/JPG → `POST /docs/upload` (extract → chunk → embed, user-scoped). |
| 📝 **AI Notes** | Curated note drafts queued for approval (grounded via chat API). |
| ☁️ **Contribute** | Account-scoped contribution + Azure ML path (planned). |
| ⚔️ **Focus Raids** | Pomodoro co-op boss battle + RAG Trivia Arena. |
| 👥 **Social** | Friends, online presence, raid invites. |
| 🏆 **Leaderboard** | Weekly & All-Time, your row pinned. |
| 🛒 **Shop** | StudyCoins economy: power-ups, themes, avatars (idempotent). |
| 🧑‍🚀 **Avatar** | Locker-style cosmetic preview/equip. |
| 👤 **Profile** | XP/rank (Novice→Legend), streak engine, activity heatmap, badges, settings. |

Cross-cutting: **Web Speech TTS**, large-text & light/dark themes, **PWA** (manifest + service
worker), and a graceful **demo-data fallback** on every backend call.

---

## 🔌 Obital backend integration

The frontend targets the Obital FastAPI backend documented in the System Documentation
(default `http://127.0.0.1:8000`). Endpoints consumed (`js/api.js`):

- `GET /health` — drives the online/offline indicator
- `GET /lessons`, `GET /lessons/{id}` — level map + quiz content
- `GET /docs`, `GET /docs/search?q=` — document explorer
- `POST /chat/sessions`, `POST /chat/sessions/{id}/messages` — AI tutor

Every response is **normalized defensively** (the backend payload shapes are loosely
specified) and the app **degrades gracefully to bundled demo data** when the backend is
offline — so the gamified UI is always testable.

### Point it at a backend
The base URL can be overridden without editing code:
```
http://127.0.0.1:5500/index.html?api=http://127.0.0.1:8000
```
Or edit `API_BASE` in [`js/config.js`](js/config.js).

> **CORS:** when the frontend and backend are on different origins, the Obital backend
> must send `Access-Control-Allow-Origin`. If it doesn't, the app stays in demo mode.

---

## 🚀 Run locally (Chrome)

No build step. Serve the folder over HTTP (service workers/modules need `http://`, not `file://`):

```bash
# from this directory
python -m http.server 5500
```
Then open **http://127.0.0.1:5500/index.html** in Chrome.

To run the full stack, start the Obital backend first (per its docs):
```powershell
python -m uvicorn backend.app.main:app --reload --port 8000
```

---

## 🧪 Automated browser test

A headless-Chrome smoke test (Puppeteer) drives the whole flow — login → quiz → result →
leaderboard → shop → docs → profile → chatbot — and asserts no console errors.

```bash
cd .test
npm install
node run.mjs      # serve the app on :5500 first
```
Current status: **13/13 steps passing, 0 errors.**

---

## 📁 Structure

```
StudyBuddy-Frontend/
├── index.html              # app shell
├── manifest.webmanifest    # PWA manifest
├── sw.js                   # service worker (offline caching)
├── css/styles.css          # full theme + animations
└── js/
    ├── app.js              # bootstrap, auth gate, routing
    ├── config.js           # backend URL + tunables
    ├── api.js              # Obital integration + graceful fallback
    ├── state.js            # coins/XP/streak/progress (localStorage)
    ├── views.js            # level map, quiz, leaderboard, shop, docs, profile
    ├── chatbot.js          # Holy Tutor widget
    ├── tts.js              # Web Speech API
    ├── fx.js               # toasts, confetti, coin float-ups
    └── seed.js             # demo/offline content
```

---

## 🔭 Next steps (from the PRD)
- Swap localStorage state for the Azure SQL / Firebase sync layer.
- Replace the offline tutor with the Obital RAG chatbot once the backend chat shape is finalized.
- Document scanner upload via `POST /docs/upload`.
