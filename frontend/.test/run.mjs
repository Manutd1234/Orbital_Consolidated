import puppeteer from 'puppeteer-core';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = 'http://127.0.0.1:5500/index.html';
const errors = [];
const logs = [];

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--window-size=1280,900'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
page.on('requestfailed', (r) => { if (r.url().includes('127.0.0.1:5500')) errors.push('ASSET FAIL: ' + r.url() + ' ' + r.failure()?.errorText); });

const step = async (name, fn) => {
  try { await fn(); console.log('✅', name); }
  catch (e) { errors.push(`STEP "${name}": ${e.message}`); console.log('❌', name, '-', e.message); }
};
const nav = async (route) => { await page.click(`.side-link[data-route="${route}"]`); await new Promise((r) => setTimeout(r, 300)); };

await page.goto(URL, { waitUntil: 'networkidle2', timeout: 20000 });

await step('login -> dashboard', async () => {
  await page.type('#username', 'TestPilot');
  await page.click('#btn-login');
  await page.waitForSelector('.dash-grid', { timeout: 5000 });
});

await step('sidebar has all feature tabs', async () => {
  const n = await page.$$eval('.side-link', (els) => els.length);
  if (n < 12) throw new Error('only ' + n + ' sidebar links');
});

await step('Learn: level map renders', async () => {
  await nav('learn');
  await page.waitForSelector('.level-map .level-node', { timeout: 5000 });
});

await step('quiz: open, answer, finish, result', async () => {
  await page.click('.level-node:not(.locked)');
  await page.waitForSelector('.modal .options .option, .modal #reveal', { timeout: 5000 });
  for (let g = 0; g < 12; g++) {
    if (await page.$('.result-card')) break;
    const reveal = await page.$('#reveal');
    if (reveal) await reveal.click();
    else { const o = await page.$('.options .option:not([disabled])'); if (o) await o.click(); }
    await new Promise((r) => setTimeout(r, 300));
    if (await page.$('.result-card')) break;
    const fin = await page.$('#finish'); if (fin) { await fin.click(); break; }
    const nx = await page.$('#next'); if (nx) { await nx.click(); await new Promise((r) => setTimeout(r, 200)); }
  }
  await page.waitForSelector('.result-card', { timeout: 5000 });
  await page.click('#close2');
});

await step('StudyBuddy AI tab embeds chat & replies', async () => {
  await nav('chat');
  await page.waitForSelector('#chat-embed .chat-panel.embedded', { timeout: 4000 });
  await page.type('#chat-input', 'explain this concept');
  await page.click('#chat-form button[type="submit"]');
  await page.waitForFunction(() => {
    const m = document.querySelectorAll('#chat-messages .msg.bot');
    return m.length >= 2 && ![...m].some((x) => x.classList.contains('typing'));
  }, { timeout: 8000 });
  // grounding tag present
  await page.waitForSelector('.msg.bot .ground-tag', { timeout: 3000 });
});

await step('Study Sets generates a quiz', async () => {
  await nav('studysets');
  await page.type('#gen-topic', 'Loops');
  await page.click('#gen-go');
  await page.waitForSelector('#gen-out .card', { timeout: 5000 });
});

await step('Upload zone renders', async () => {
  await nav('upload');
  await page.waitForSelector('#dz', { timeout: 4000 });
});

await step('AI Notes drafts a note', async () => {
  await nav('notes');
  await page.type('#note-topic', "Faraday's Law");
  await page.click('#note-go');
  await page.waitForSelector('#note-out .card', { timeout: 6000 });
});

await step('Contribute renders', async () => { await nav('contribute'); await page.waitForSelector('.empty-state', { timeout: 4000 }); });

await step('Game: start raid ticks HP', async () => {
  await nav('game');
  await page.waitForSelector('#raid-start', { timeout: 4000 });
  await page.click('#raid-start');
  await page.waitForFunction(() => parseFloat(document.getElementById('hp').style.width) < 100, { timeout: 4000 });
  await page.click('#raid-leave');
});

await step('Social lists friends', async () => { await nav('social'); await page.waitForSelector('.friend-row', { timeout: 4000 }); });
await step('Leaderboard', async () => { await nav('leaderboard'); await page.waitForSelector('.lb-row.me', { timeout: 4000 }); });
await step('Shop', async () => { await nav('shop'); await page.waitForSelector('.shop-item', { timeout: 4000 }); });
await step('Avatar locker', async () => { await nav('avatar'); await page.waitForSelector('.cosmetic', { timeout: 4000 }); });
await step('Library search', async () => {
  await nav('library');
  await page.waitForSelector('#doc-list .doc-item', { timeout: 4000 });
});
await step('Profile', async () => { await nav('profile'); await page.waitForSelector('.stat-grid .stat-box', { timeout: 4000 }); });

await step('Dashboard back, HUD coins numeric', async () => {
  await nav('dashboard');
  const c = await page.$eval('#hud-coins', (e) => parseInt(e.textContent));
  if (!(c >= 0)) throw new Error('coins NaN');
});

await nav('dashboard');
await page.screenshot({ path: 'dashboard.png' });
await nav('chat');
await page.screenshot({ path: 'chattab.png' });
await nav('game');
await page.screenshot({ path: 'game.png' });

await browser.close();
console.log('\n--- CONSOLE (errors/warns) ---');
logs.filter((l) => /error|warn/i.test(l)).forEach((l) => console.log(l));
console.log('\n--- ERRORS (' + errors.length + ') ---');
errors.forEach((e) => console.log('•', e));
process.exit(errors.length ? 1 : 0);
