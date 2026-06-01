# StudyBuddy — Gamified Frontend for Obital

A gamified, Candy-Crush-style learning UI that integrates with the **Obital** FastAPI
backend. Built as a zero-build Progressive Web App (vanilla JS + ES modules) so it runs
instantly in Chrome with no bundler or `npm install` required.

> Designed against the *StudyBuddy PRD v1.0* (gamification, leaderboard, shop, streaks,
> AI chatbot, TTS, PWA) and the *Obital System Documentation* API contract.

---

## ✨ Features

| Area | What it does |
|------|--------------|
| 🗺️ **Level Map** | Winding Candy-Crush-style path with sequential locking, stars, and subject tabs. Levels are sourced from the Obital `GET /lessons` endpoint (falls back to bundled demo content). |
| 🎮 **Quiz / Flashcards** | MCQ cards with colour feedback, 3-life system, flashcard flip + self-rating, progress bar, hint/skip power-ups. |
| 🏆 **Leaderboard** | Weekly & All-Time tabs, ranked rivals, your row pinned. |
| 🛒 **Shop** | StudyCoins economy: streak freeze, power-ups, themes, avatars. Idempotent purchases. |
| 👤 **Profile** | XP/rank progression (Novice → Legend), streak engine, GitHub-style activity heatmap, achievement badges, settings. |
| 📚 **Docs Explorer** | Browse & search ingested documents via `GET /docs` and `GET /docs/search`. |
| 🤖 **Holy Tutor Chatbot** | Context-aware side panel wired to `POST /chat/sessions` + `/messages`, with an offline tutor fallback. |
| 🔊 **Text-to-Speech** | Web Speech API for questions & chatbot replies, adjustable speed, large-text mode. |
| 📲 **PWA** | Web manifest + service worker (cache-first static, network-first API). Installable & offline-capable. |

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
