// App bootstrap: auth gate, sidebar nav (one tab per feature), routing,
// theme, chatbot. All backend traffic goes through the centralised api.js.
import * as api from './api.js';
import * as S from './state.js';
import { CONFIG, FEATURES, STATUS_LABEL } from './config.js';
import * as V from './views.js';
import { initChatbot } from './chatbot.js';

const el = (id) => document.getElementById(id);

const ROUTES = {
  dashboard: V.renderDashboard,
  learn: V.renderHome,
  library: V.renderLibrary,
  chat: V.renderChatTab,
  studysets: V.renderStudySets,
  upload: V.renderUpload,
  notes: V.renderNotes,
  contribute: V.renderContribute,
  game: V.renderGame,
  social: V.renderSocial,
  leaderboard: V.renderLeaderboard,
  shop: V.renderShop,
  avatar: V.renderAvatar,
  profile: V.renderProfile,
};

const GROUP_LABEL = { main: 'Learn', create: 'Create', play: 'Play & Earn', foot: 'Account' };
const MOBILE_TABS = ['dashboard', 'learn', 'chat', 'game', 'profile'];

let currentRoute = 'dashboard';

function buildNav() {
  // sidebar grouped links
  const sn = el('side-nav');
  let html = '';
  let lastGroup = null;
  FEATURES.forEach((f) => {
    if (f.group !== lastGroup) { html += `<div class="side-group-label">${GROUP_LABEL[f.group] || ''}</div>`; lastGroup = f.group; }
    html += `<button class="side-link" data-route="${f.id}">
      <span class="si-ico">${f.icon}</span>${f.label}
      ${f.status !== 'done' ? `<span class="si-status status-badge status-${f.status}">${STATUS_LABEL[f.status]}</span>` : ''}
    </button>`;
  });
  sn.innerHTML = html;
  sn.querySelectorAll('.side-link').forEach((b) => b.onclick = () => { navigate(b.dataset.route); closeSidebar(); });

  // mobile bottom nav (subset)
  el('navbar').innerHTML = MOBILE_TABS.map((id) => {
    const f = FEATURES.find((x) => x.id === id);
    return `<button class="nav-btn" data-route="${id}"><span>${f.icon}</span>${f.label}</button>`;
  }).join('');
  el('navbar').querySelectorAll('.nav-btn').forEach((b) => b.onclick = () => navigate(b.dataset.route));
}

function navigate(route) {
  // leaving the chat tab: dock the panel back to the body
  if (currentRoute === 'chat' && route !== 'chat') V.dockChat();
  currentRoute = route;
  document.querySelectorAll('.side-link, .nav-btn').forEach((b) =>
    b.classList.toggle('active', b.dataset.route === route));
  const f = FEATURES.find((x) => x.id === route);
  el('hud-title').textContent = f ? f.label : 'StudyBuddy';
  (ROUTES[route] || V.renderDashboard)();
}

function openSidebar() { el('sidebar').classList.add('open'); el('scrim').classList.add('show'); }
function closeSidebar() { el('sidebar').classList.remove('open'); el('scrim').classList.remove('show'); }

async function enterApp() {
  el('auth-screen').classList.add('hidden');
  el('app').classList.remove('hidden');
  document.body.classList.toggle('large-text', S.getState().settings.largeText);
  document.body.classList.toggle('light', S.getState().settings.theme === 'light');

  buildNav();
  V.setNavigator(navigate);
  el('hamburger').onclick = openSidebar;
  el('scrim').onclick = closeSidebar;
  el('theme-toggle').onclick = () => {
    const light = !document.body.classList.contains('light');
    document.body.classList.toggle('light', light);
    S.setSetting('theme', light ? 'light' : 'dark');
  };

  initChatbot();
  await api.checkHealth();
  navigate('dashboard');

  setInterval(async () => { await api.checkHealth(); V.refreshHUD(); }, 15000);
}

function init() {
  // auth: login / signup tabs (PIN optional, per System Docs §7.1 — 4–12 digits)
  let mode = 'login';
  el('tab-login').onclick = () => { mode = 'login'; el('tab-login').classList.add('active'); el('tab-signup').classList.remove('active'); el('btn-login').textContent = 'Launch 🚀'; };
  el('tab-signup').onclick = () => { mode = 'signup'; el('tab-signup').classList.add('active'); el('tab-login').classList.remove('active'); el('btn-login').textContent = 'Create account 🚀'; };

  const doLogin = () => {
    const name = el('username').value.trim() || 'Astronaut';
    const pin = el('pin').value.trim();
    if (pin && !/^\d{4,12}$/.test(pin)) { el('backend-status').textContent = '⚠️ PIN must be 4–12 digits'; el('backend-status').className = 'backend-status off'; return; }
    S.login(name);
    enterApp();
  };
  el('btn-login').onclick = doLogin;
  el('pin').addEventListener('keydown', (e) => { if (e.key === 'Enter') doLogin(); });
  el('username').addEventListener('keydown', (e) => { if (e.key === 'Enter') doLogin(); });
  if (S.isLoggedIn()) el('username').value = S.getState().username;

  const status = el('backend-status');
  api.checkHealth().then((online) => {
    if (online) { status.textContent = '🟢 Obital backend online (' + CONFIG.API_BASE + ')'; status.className = 'backend-status ok'; }
    else { status.textContent = '🟡 Backend offline — demo mode with sample content'; status.className = 'backend-status off'; }
  });
}

if ('speechSynthesis' in window) window.speechSynthesis.getVoices();
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));

init();
