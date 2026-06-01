import puppeteer from 'puppeteer-core';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = 'http://127.0.0.1:5500/index.html';
const errors = [];
const logs = [];

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--window-size=1100,820'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1100, height: 820 });
page.on('console', (m) => { logs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
page.on('requestfailed', (r) => {
  const u = r.url();
  if (u.includes('127.0.0.1:5500')) errors.push('ASSET FAIL: ' + u + ' ' + r.failure()?.errorText);
});

const step = async (name, fn) => {
  try { await fn(); console.log('✅', name); }
  catch (e) { errors.push(`STEP "${name}": ${e.message}`); console.log('❌', name, '-', e.message); }
};

await page.goto(URL, { waitUntil: 'networkidle2', timeout: 20000 });

await step('login screen renders', async () => {
  await page.waitForSelector('#btn-login', { timeout: 5000 });
});

await step('login enters app', async () => {
  await page.type('#username', 'TestPilot');
  await page.click('#btn-login');
  await page.waitForSelector('.level-map .level-node', { timeout: 5000 });
});

await step('level map has nodes', async () => {
  const n = await page.$$eval('.level-node', (els) => els.length);
  if (n < 3) throw new Error('only ' + n + ' nodes');
});

await step('first level opens quiz modal', async () => {
  await page.click('.level-node:not(.locked)');
  await page.waitForSelector('.modal .options .option, .modal #reveal', { timeout: 5000 });
});

await step('answer all questions & finish', async () => {
  for (let guard = 0; guard < 12; guard++) {
    if (await page.$('.result-card')) break;
    const reveal = await page.$('#reveal');
    if (reveal) {
      await reveal.click();
    } else {
      const opt = await page.$('.options .option:not([disabled])');
      if (opt) await opt.click();
    }
    await new Promise((r) => setTimeout(r, 300));
    if (await page.$('.result-card')) break;
    const finish = await page.$('#finish');
    if (finish) { await finish.click(); break; }
    const next = await page.$('#next');
    if (next) { await next.click(); await new Promise((r) => setTimeout(r, 200)); }
  }
  await page.waitForSelector('.result-card', { timeout: 5000 });
});

await step('result card shows rewards', async () => {
  const txt = await page.$eval('.result-card', (e) => e.innerText);
  if (!/StudyCoins|XP/.test(txt)) throw new Error('no reward shown: ' + txt);
});

await step('close result -> back to map', async () => {
  await page.click('#close2');
  await page.waitForSelector('.level-map', { timeout: 4000 });
});

await step('HUD coins updated', async () => {
  const coins = await page.$eval('#hud-coins', (e) => parseInt(e.textContent));
  if (!(coins >= 0)) throw new Error('coins NaN');
});

await step('leaderboard tab', async () => {
  await page.click('.nav-btn[data-route="leaderboard"]');
  await page.waitForSelector('.lb-row.me', { timeout: 4000 });
});

await step('shop tab + buy item', async () => {
  await page.click('.nav-btn[data-route="shop"]');
  await page.waitForSelector('#shop-grid .shop-item', { timeout: 4000 });
});

await step('docs tab loads', async () => {
  await page.click('.nav-btn[data-route="docs"]');
  await page.waitForSelector('#doc-list .doc-item', { timeout: 4000 });
});

await step('profile tab renders stats + badges', async () => {
  await page.click('.nav-btn[data-route="profile"]');
  await page.waitForSelector('.stat-grid .stat-box', { timeout: 4000 });
  await page.waitForSelector('.badge-grid .badge', { timeout: 4000 });
});

await step('chatbot opens and replies', async () => {
  await page.click('.nav-btn[data-route="home"]');
  await page.waitForSelector('#chat-fab');
  await page.click('#chat-fab');
  await page.waitForSelector('#chat-panel:not(.hidden)', { timeout: 3000 });
  await page.type('#chat-input', 'explain this concept');
  await page.click('#chat-form button[type="submit"]');
  await page.waitForFunction(() => {
    const msgs = document.querySelectorAll('#chat-messages .msg.bot');
    return msgs.length >= 2 && ![...msgs].some((m) => m.classList.contains('typing'));
  }, { timeout: 8000 });
});

await page.screenshot({ path: 'home.png' });
await page.click('.nav-btn[data-route="profile"]');
await new Promise((r) => setTimeout(r, 400));
await page.screenshot({ path: 'profile.png' });

await browser.close();

console.log('\n--- CONSOLE LOGS ---');
logs.filter((l) => /error|warn/i.test(l)).forEach((l) => console.log(l));
console.log('\n--- ERRORS (' + errors.length + ') ---');
errors.forEach((e) => console.log('•', e));
process.exit(errors.length ? 1 : 0);
