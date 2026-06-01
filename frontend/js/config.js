// StudyBuddy configuration
// The Obital backend (FastAPI) defaults to http://127.0.0.1:8000 per System Documentation §9.1
export const CONFIG = {
  // Allow override via ?api=  query param for testing against other hosts
  API_BASE:
    new URLSearchParams(location.search).get('api') ||
    'http://127.0.0.1:8000',
  // tenant/account id the Obital pipeline writes under (System Docs §3)
  ACCOUNT_ID: 'admin',
  HEALTH_TIMEOUT_MS: 2500,
  CHAT_TIMEOUT_MS: 30000,
  RANKS: ['Novice', 'Scholar', 'Expert', 'Master', 'Legend'],
  XP_PER_RANK: 500,
  COINS_PER_LEVEL: 10,
  STREAK_BONUS: 50,
  PASS_THRESHOLD: 0.58, // mirrors offline grading pass criterion (System Docs §6.1)
  LIBRARY_TOTAL: 25702, // poster headline catalog size
};

// Single navigation registry — one entry per feature/tab (poster IA).
// status: done | progress | backend | planned   (mirrors the poster status tags)
export const FEATURES = [
  { id: 'dashboard',  label: 'Dashboard',     icon: '🏠', status: 'done',     group: 'main' },
  { id: 'learn',      label: 'Learn',         icon: '🗺️', status: 'done',     group: 'main' },
  { id: 'library',    label: 'Library',       icon: '📚', status: 'done',     group: 'main' },
  { id: 'chat',       label: 'StudyBuddy AI', icon: '🤖', status: 'progress', group: 'main' },
  { id: 'studysets',  label: 'Study Sets',    icon: '🧩', status: 'progress', group: 'create' },
  { id: 'upload',     label: 'Upload / Parse',icon: '📤', status: 'progress', group: 'create' },
  { id: 'notes',      label: 'AI Notes',      icon: '📝', status: 'backend',  group: 'create' },
  { id: 'contribute', label: 'Contribute',    icon: '☁️', status: 'planned',  group: 'create' },
  { id: 'game',       label: 'Focus Raids',   icon: '⚔️', status: 'done',     group: 'play' },
  { id: 'social',     label: 'Social',        icon: '👥', status: 'done',     group: 'play' },
  { id: 'leaderboard',label: 'Leaderboard',   icon: '🏆', status: 'done',     group: 'play' },
  { id: 'shop',       label: 'Shop',          icon: '🛒', status: 'done',     group: 'play' },
  { id: 'avatar',     label: 'Avatar',        icon: '🧑‍🚀', status: 'done',  group: 'play' },
  { id: 'profile',    label: 'Profile',       icon: '👤', status: 'done',     group: 'foot' },
];

export const STATUS_LABEL = {
  done: 'Done', progress: 'In progress', backend: 'Backend', planned: 'Planned',
};
