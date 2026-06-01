import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:'new', args:['--no-sandbox'] });
const p = await b.newPage();
await p.setViewport({width:1100,height:820});
await p.goto('http://127.0.0.1:5500/index.html', {waitUntil:'networkidle2'});
await p.type('#username','Nova');
await p.click('#btn-login');
await p.waitForSelector('.level-node');
const snap = async (route, file, sel) => {
  await p.click(`.nav-btn[data-route="${route}"]`);
  await p.waitForSelector(sel, {timeout:5000});
  await new Promise(r=>setTimeout(r,400));
  await p.screenshot({path:file});
  console.log('shot', file);
};
await snap('leaderboard','lb.png','.lb-row.me');
await snap('shop','shop.png','.shop-item');
await snap('profile','prof.png','.stat-grid');
// open a quiz for a question shot
await p.click('.nav-btn[data-route="home"]');
await p.waitForSelector('.level-node:not(.locked)');
await p.click('.level-node:not(.locked)');
await p.waitForSelector('.options .option');
await new Promise(r=>setTimeout(r,300));
await p.screenshot({path:'quiz.png'});
console.log('shot quiz.png');
await b.close();
