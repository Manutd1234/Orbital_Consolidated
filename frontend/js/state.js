// Game state: coins, XP, streaks, level progress. Persisted to localStorage
// (the PRD's Azure/Firebase sync would slot in here behind the same API).

import { CONFIG } from './config.js';

const KEY = 'studybuddy.state';

const DEFAULT = {
  username: '',
  coins: 0,
  xp: 0,
  longest_streak: 0,
  current_streak: 0,
  last_activity_date: null,
  progress: {},      // levelId -> { status, stars, score }
  inventory: {},     // itemId -> count
  activity: {},      // 'YYYY-MM-DD' -> levels completed that day
  threeStars: 0,
  settings: { tts: false, largeText: false, ttsRate: 1, theme: 'dark' },
  dailyGoal: 3, // levels per day
};

let state = load();

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    return { ...structuredClone(DEFAULT), ...(raw || {}) };
  } catch {
    return structuredClone(DEFAULT);
  }
}

export function save() {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function getState() { return state; }

export function isLoggedIn() { return !!state.username; }

export function login(username) {
  if (state.username !== username) {
    // fresh profile per username
    state = { ...structuredClone(DEFAULT), username };
  }
  touchStreak();
  save();
}

export function logout() {
  state = structuredClone(DEFAULT);
  save();
}

// ---------- streak ----------
function todayStr() { return new Date().toISOString().slice(0, 10); }

function daysBetween(a, b) {
  const d1 = new Date(a + 'T00:00:00');
  const d2 = new Date(b + 'T00:00:00');
  return Math.round((d2 - d1) / 86400000);
}

export function touchStreak() {
  const today = todayStr();
  if (state.last_activity_date === today) return;
  if (!state.last_activity_date) {
    state.current_streak = 1;
  } else {
    const gap = daysBetween(state.last_activity_date, today);
    if (gap === 1) state.current_streak += 1;
    else if (gap > 1) {
      if ((state.inventory.freeze || 0) > 0 && gap === 2) {
        state.inventory.freeze -= 1; // freeze saves a 1-day skip
      } else {
        state.current_streak = 1;
      }
    }
  }
  state.last_activity_date = today;
  state.longest_streak = Math.max(state.longest_streak, state.current_streak);
  save();
}

// ---------- rank / xp ----------
export function rankInfo() {
  const idx = Math.min(CONFIG.RANKS.length - 1, Math.floor(state.xp / CONFIG.XP_PER_RANK));
  const into = state.xp % CONFIG.XP_PER_RANK;
  return { name: CONFIG.RANKS[idx], pct: Math.round((into / CONFIG.XP_PER_RANK) * 100) };
}

// ---------- progress ----------
export function levelStatus(levelId, indexInPath, path) {
  const p = state.progress[levelId];
  if (p?.status === 'completed') return 'completed';
  if (indexInPath === 0) return 'unlocked';
  const prev = path[indexInPath - 1];
  return state.progress[prev.id]?.status === 'completed' ? 'unlocked' : 'locked';
}

export function completedCount() {
  return Object.values(state.progress).filter((p) => p.status === 'completed').length;
}

// Record a level completion. Returns reward summary for the UI.
export function completeLevel(levelId, { correct, total }) {
  const ratio = total ? correct / total : 0;
  const stars = ratio >= 0.99 ? 3 : ratio >= 0.66 ? 2 : ratio >= CONFIG.PASS_THRESHOLD ? 1 : 0;
  const passed = stars >= 1;

  const prevBest = state.progress[levelId]?.stars || 0;
  const wasCompleted = state.progress[levelId]?.status === 'completed';

  let coins = 0, xp = 0, streakBonus = 0;
  if (passed) {
    state.progress[levelId] = {
      status: 'completed',
      stars: Math.max(prevBest, stars),
      score: Math.round(ratio * 100),
    };
    if (!wasCompleted) {
      coins = CONFIG.COINS_PER_LEVEL;
      xp = 50 * stars;
      const mult = powerupActive('double') ? 2 : 1;
      xp *= mult;
      if (stars === 3) state.threeStars += 1;

      // log activity for heatmap + streak
      const today = todayStr();
      touchStreak();
      state.activity[today] = (state.activity[today] || 0) + 1;
      if (state.current_streak === 7) { streakBonus = CONFIG.STREAK_BONUS; coins += streakBonus; }
    }
  }
  state.coins += coins;
  state.xp += xp;
  save();
  return { passed, stars, coins, xp, streakBonus, score: Math.round(ratio * 100) };
}

// ---------- shop / powerups ----------
export function buyItem(item) {
  if (state.coins < item.cost) return { ok: false, reason: 'Not enough coins' };
  // idempotent for non-consumables
  if (['theme', 'avatar'].includes(item.type) && state.inventory[item.id]) {
    return { ok: true, already: true };
  }
  state.coins -= item.cost;
  state.inventory[item.id] = (state.inventory[item.id] || 0) + 1;
  if (item.id === 'double') state.inventory.doubleUntil = Date.now() + 30 * 60 * 1000;
  save();
  return { ok: true };
}

export function owns(itemId) { return (state.inventory[itemId] || 0) > 0; }

export function powerupActive(id) {
  if (id === 'double') return (state.inventory.doubleUntil || 0) > Date.now();
  return owns(id);
}

export function consume(itemId) {
  if ((state.inventory[itemId] || 0) > 0) { state.inventory[itemId] -= 1; save(); return true; }
  return false;
}

export function setSetting(key, val) { state.settings[key] = val; save(); }
export function setDailyGoal(n) { state.dailyGoal = Math.max(1, n | 0); save(); }

// levels completed today (for dashboard goal ring)
export function todayCount() { return state.activity[new Date().toISOString().slice(0, 10)] || 0; }
