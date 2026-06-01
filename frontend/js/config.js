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
  RANKS: ['Novice', 'Scholar', 'Expert', 'Master', 'Legend'],
  XP_PER_RANK: 500,
  COINS_PER_LEVEL: 10,
  STREAK_BONUS: 50,
  PASS_THRESHOLD: 0.58, // mirrors offline grading pass criterion (System Docs §6.1)
};
