// App bootstrap: auth gate, backend health check, routing, chatbot init.
import * as api from './api.js';
import * as S from './state.js';
import { CONFIG } from './config.js';
import * as V from './views.js';
import { initChatbot } from './chatbot.js';

const el = (id) => document.getElementById(id);

const ROUTES = {
  home: V.renderHome,
  leaderboard: V.renderLeaderboard,
  shop: V.renderShop,
  docs: V.renderDocs,
  profile: V.renderProfile,
};

function navigate(route) {
  document.querySelectorAll('.nav-btn').forEach((b) =>
    b.classList.toggle('active', b.dataset.route === route));
  (ROUTES[route] || V.renderHome)();
}

async function enterApp() {
  el('auth-screen').classList.add('hidden');
  el('app').classList.remove('hidden');
  document.body.classList.toggle('large-text', S.getState().settings.largeText);

  document.querySelectorAll('.nav-btn').forEach((b) =>
    b.onclick = () => navigate(b.dataset.route));

  initChatbot();
  // make sure we know backend online/offline before fetching content
  await api.checkHealth();
  navigate('home');

  // keep connection dot fresh
  setInterval(async () => { await api.checkHealth(); V.refreshHUD(); }, 15000);
}

function init() {
  // Wire auth handlers FIRST so the UI is interactive immediately
  // (the backend probe must never block login).
  const doLogin = () => {
    const name = el('username').value.trim() || 'Astronaut';
    S.login(name);
    enterApp();
  };
  el('btn-login').onclick = doLogin;
  el('username').addEventListener('keydown', (e) => { if (e.key === 'Enter') doLogin(); });

  // auto-resume an existing session
  if (S.isLoggedIn()) {
    el('username').value = S.getState().username;
  }

  // backend health probe (async, drives online/offline mode + status text)
  const status = el('backend-status');
  api.checkHealth().then((online) => {
    if (online) {
      status.textContent = '🟢 Obital backend online (' + CONFIG.API_BASE + ')';
      status.className = 'backend-status ok';
    } else {
      status.textContent = '🟡 Backend offline — running in demo mode with sample content';
      status.className = 'backend-status off';
    }
    V.refreshHUD?.();
  });
}

// preload voices for TTS
if ('speechSynthesis' in window) window.speechSynthesis.getVoices();

// register service worker for PWA / offline caching (PRD Feature 7)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* non-fatal */ });
  });
}

init();
