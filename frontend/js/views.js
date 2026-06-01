// View renderers for each tab + the quiz/flashcard modal.
import * as api from './api.js';
import * as S from './state.js';
import * as SEED from './seed.js';
import { CONFIG } from './config.js';
import { toast, coinFloat, confetti } from './fx.js';
import { speak } from './tts.js';
import { openChat, setChatContext, rehydrate } from './chatbot.js';
import { FEATURES, STATUS_LABEL } from './config.js';

const el = (id) => document.getElementById(id);
const view = () => el('view');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let MAP = null;        // { subjects, levels }
let activeSubject = null;

// navigation hook injected by app.js so views can route between tabs
let navFn = null;
export function setNavigator(fn) { navFn = fn; }
function go(route) { navFn && navFn(route); }

export async function refreshHUD() {
  const st = S.getState();
  el('hud-coins').textContent = st.coins;
  el('hud-streak').textContent = st.current_streak;
  el('streak-flame').textContent = (st.inventory.freeze || 0) > 0 ? '🧊' : '🔥';
  const r = S.rankInfo();
  el('hud-rank').textContent = r.name;
  el('hud-xp-fill').style.width = r.pct + '%';
  el('conn-dot').className = 'connection-dot ' + (api.backend.online ? 'online' : 'offline');
  el('conn-dot').title = api.backend.online ? 'Backend online (Obital @ ' + CONFIG.API_BASE + ')' : 'Backend offline — demo data';
}

// =================== HOME / LEVEL MAP ===================
export async function renderHome() {
  view().innerHTML = `<h2 class="section-title">Your learning path</h2>
    <p class="section-sub">Complete a level to unlock the next. Earn 🪙 and ⭐ as you climb.</p>
    <div class="tabs" id="subject-tabs"></div>
    <div class="level-map" id="level-map"></div>`;

  if (!MAP) MAP = await api.getLessons();
  if (!activeSubject) activeSubject = MAP.subjects[0]?.id;

  const tabs = el('subject-tabs');
  tabs.innerHTML = MAP.subjects.map((s) =>
    `<button class="tab ${s.id === activeSubject ? 'active' : ''}" data-sub="${esc(s.id)}">${s.icon || '📘'} ${esc(s.name)}</button>`
  ).join('');
  tabs.querySelectorAll('.tab').forEach((b) => b.onclick = () => { activeSubject = b.dataset.sub; renderHome(); });

  drawMap();
  refreshHUD();
}

function drawMap() {
  const path = MAP.levels[activeSubject] || [];
  const map = el('level-map');
  map.innerHTML = '';
  path.forEach((lvl, i) => {
    const status = S.levelStatus(lvl.id, i, path);
    const p = S.getState().progress[lvl.id];
    const row = document.createElement('div');
    row.className = 'level-row';
    const node = document.createElement('button');
    node.className = `level-node off-${i % 4} ${status}`;
    if (status === 'locked') {
      node.innerHTML = `<span class="padlock">🔒</span>`;
      node.onclick = () => toast('🔒 Complete the previous level first');
    } else {
      const stars = p?.stars ? `<div class="stars">${'⭐'.repeat(p.stars)}</div>` : '';
      node.innerHTML = `${stars}<span class="lvl-num">${lvl.level_number}</span><span class="lvl-type">${esc(lvl.type)}</span>`;
      node.onclick = () => startLevel(lvl);
    }
    row.appendChild(node);
    map.appendChild(row);
    if (i < path.length - 1) {
      const c = document.createElement('div');
      c.className = 'level-connector';
      map.appendChild(c);
    }
  });
}

// =================== QUIZ / FLASHCARD MODAL ===================
async function startLevel(lvl) {
  setChatContext({ topic: lvl.title, levelId: lvl.id });
  const content = await api.getLevelContent(lvl);
  if (content.type === 'flashcard') return runFlashcards(lvl, content.cards);
  return runQuiz(lvl, content.questions);
}

function modalShell(title, inner) {
  const back = document.createElement('div');
  back.className = 'modal-backdrop';
  back.innerHTML = `<div class="modal">
    <div class="modal-head"><strong>${esc(title)}</strong>
      <div class="lives" id="lives"></div>
      <button class="icon-btn" id="modal-x">✕</button></div>
    <div class="progress-bar"><div class="progress-fill" id="pbar"></div></div>
    <div class="modal-body" id="mbody">${inner}</div>
  </div>`;
  document.body.appendChild(back);
  back.querySelector('#modal-x').onclick = () => back.remove();
  return back;
}

function runQuiz(lvl, questions) {
  let idx = 0, correct = 0, lives = 3;
  const back = modalShell(`Level ${lvl.level_number}: ${lvl.title}`, '');
  const body = back.querySelector('#mbody');
  const livesEl = back.querySelector('#lives');
  const pbar = back.querySelector('#pbar');

  const renderLives = () => livesEl.innerHTML = '❤️'.repeat(lives) + '🖤'.repeat(3 - lives);

  function show() {
    pbar.style.width = (idx / questions.length) * 100 + '%';
    renderLives();
    const q = questions[idx];
    if (S.getState().settings.tts) speak(q.body);

    if (q.type === 'open') {
      body.innerHTML = `<div class="question-body">${esc(q.body)}</div>
        <button class="btn btn-ghost btn-block" id="reveal">Reveal answer</button>
        <div id="open-ans"></div>`;
      body.querySelector('#reveal').onclick = () => {
        body.querySelector('#open-ans').innerHTML =
          `<div class="explanation"><strong>Answer:</strong> ${esc(q.answer)}<br>${esc(q.explanation)}</div>`;
        afterAnswer(true, true);
      };
      return;
    }

    body.innerHTML = `<div class="question-body">${esc(q.body)}</div>
      <div class="options">${q.options.map((o, i) => `<button class="option" data-i="${i}">${esc(o)}</button>`).join('')}</div>
      <div class="hint-slot"></div>
      <div id="post"></div>`;

    let hintUsed = false;
    if (S.powerupActive('hint') || S.owns('hint')) {
      const slot = body.querySelector('.hint-slot');
      const hb = document.createElement('button');
      hb.className = 'btn btn-ghost'; hb.style.marginTop = '10px'; hb.textContent = '💡 Use Hint (removes a wrong option)';
      hb.onclick = () => {
        if (hintUsed || !S.consume('hint')) return;
        hintUsed = true; hb.remove();
        const wrongs = [...body.querySelectorAll('.option')].filter((b) => q.options[+b.dataset.i] !== q.answer);
        if (wrongs[0]) { wrongs[0].disabled = true; wrongs[0].style.opacity = .35; }
        refreshHUD();
      };
      slot.appendChild(hb);
    }

    body.querySelectorAll('.option').forEach((b) => b.onclick = () => {
      const chosen = q.options[+b.dataset.i];
      const ok = chosen === q.answer;
      body.querySelectorAll('.option').forEach((x) => {
        x.disabled = true;
        if (q.options[+x.dataset.i] === q.answer) x.classList.add('correct');
      });
      if (!ok) { b.classList.add('wrong'); lives--; renderLives(); }
      const r = b.getBoundingClientRect();
      if (ok) coinFloat(r.left + r.width / 2, r.top, '✓');
      body.querySelector('#post').innerHTML =
        `<div class="explanation">${ok ? '✅ Correct! ' : '❌ Not quite. '}${esc(q.explanation)}</div>`;
      afterAnswer(ok);
    });
  }

  function afterAnswer(ok, isOpen) {
    if (ok) correct++;
    const post = body.querySelector('#post') || body.querySelector('#open-ans');
    const next = document.createElement('div');
    next.className = 'modal-actions';
    const askBtn = `<button class="btn btn-ghost" id="ask">🤖 Ask tutor</button>`;
    if (lives <= 0) {
      // Out of lives — route to the (fail) result card, not a dead-end.
      next.innerHTML = `${askBtn}<button class="btn btn-primary" id="finish">See results →</button>`;
    } else if (idx < questions.length - 1) {
      next.innerHTML = `${askBtn}<button class="btn btn-primary" id="next">Next →</button>`;
    } else {
      next.innerHTML = `<button class="btn btn-primary" id="finish">Finish ✓</button>`;
    }
    post.appendChild(next);
    next.querySelector('#ask') && (next.querySelector('#ask').onclick = () => openChat(ok ? '' : 'Why was I wrong?'));
    next.querySelector('#next') && (next.querySelector('#next').onclick = () => { idx++; show(); });
    next.querySelector('#finish') && (next.querySelector('#finish').onclick = () => finishLevel(back, lvl, correct, questions.length));
  }

  show();
}

function runFlashcards(lvl, cards) {
  let idx = 0, known = 0;
  const back = modalShell(`Level ${lvl.level_number}: ${lvl.title}`, '');
  const body = back.querySelector('#mbody');
  const pbar = back.querySelector('#pbar');
  back.querySelector('#lives').innerHTML = '🃏';

  function show() {
    pbar.style.width = (idx / cards.length) * 100 + '%';
    const c = cards[idx];
    if (S.getState().settings.tts) speak(c.front);
    body.innerHTML = `
      <div class="flashcard" id="fc"><div class="flashcard-inner">
        <div class="flash-face">${esc(c.front)}</div>
        <div class="flash-face flash-back">${esc(c.back)}</div>
      </div></div>
      <p class="section-sub" style="text-align:center">Tap the card to flip</p>
      <div class="modal-actions" id="rate" style="display:none">
        <button class="btn btn-ghost" data-r="again">Again</button>
        <button class="btn btn-ghost" data-r="hard">Hard</button>
        <button class="btn btn-primary" data-r="easy">Easy ✓</button>
      </div>`;
    const fc = body.querySelector('#fc');
    fc.onclick = () => {
      fc.classList.toggle('flipped');
      if (fc.classList.contains('flipped')) {
        body.querySelector('#rate').style.display = 'flex';
        if (S.getState().settings.tts) speak(c.back);
      }
    };
    body.querySelectorAll('#rate button').forEach((b) => b.onclick = () => {
      if (b.dataset.r === 'easy') known++;
      idx++;
      if (idx < cards.length) show();
      else finishLevel(back, lvl, known, cards.length);
    });
  }
  show();
}

function finishLevel(back, lvl, correct, total) {
  const reward = S.completeLevel(lvl.id, { correct, total });
  const body = back.querySelector('#mbody');
  back.querySelector('.progress-bar').style.display = 'none';
  back.querySelector('#lives').innerHTML = '';
  if (reward.passed) confetti();

  body.innerHTML = `<div class="result-card">
    <div class="big-stars">${reward.passed ? '⭐'.repeat(reward.stars) + '☆'.repeat(3 - reward.stars) : '😵'}</div>
    <h2 class="section-title">${reward.passed ? 'Level Complete!' : 'Level Failed'}</h2>
    <p class="section-sub">Score: ${reward.score}%${reward.passed ? '' : ` — need ${Math.round(CONFIG.PASS_THRESHOLD * 100)}% to pass`}</p>
    <div class="reward-row">
      <div class="reward">+${reward.coins}<small>🪙 StudyCoins</small></div>
      <div class="reward">+${reward.xp}<small>⭐ XP</small></div>
    </div>
    ${reward.streakBonus ? `<p style="color:var(--gold);font-weight:700">🔥 7-day streak! +${reward.streakBonus} bonus coins</p>` : ''}
    <div class="modal-actions" style="justify-content:center">
      ${reward.passed ? '' : '<button class="btn btn-gold" id="retry2">Retry</button>'}
      <button class="btn btn-primary" id="close2">${reward.passed ? 'Continue' : 'Back to map'}</button>
    </div>
  </div>`;
  body.querySelector('#retry2') && (body.querySelector('#retry2').onclick = () => { back.remove(); startLevel(lvl); });
  body.querySelector('#close2').onclick = () => { back.remove(); renderHome(); };
  refreshHUD();
}

// =================== LEADERBOARD ===================
export function renderLeaderboard() {
  const st = S.getState();
  const myPoints = st.xp + st.coins;
  let tab = 'weekly';

  function draw() {
    const rivals = SEED.SEED_RIVALS.map((r) => ({
      ...r,
      points: tab === 'weekly' ? Math.round(r.base * 0.4) : r.base,
    }));
    const me = { username: st.username, avatar: S.owns('avatar-rocket') ? '🚀' : '🧑‍🚀', points: tab === 'weekly' ? myPoints : myPoints, me: true };
    const all = [...rivals, me].sort((a, b) => b.points - a.points);
    const rows = all.map((u, i) => {
      const rankClass = i === 0 ? 'top1' : i === 1 ? 'top2' : i === 2 ? 'top3' : '';
      return `<div class="lb-row ${u.me ? 'me' : ''}">
        <div class="lb-rank ${rankClass}">${i + 1}</div>
        <div class="lb-avatar">${u.avatar}</div>
        <div class="lb-name">${esc(u.username)}${u.me ? ' (You)' : ''}</div>
        <div class="lb-points">${u.points} pts</div>
      </div>`;
    }).join('');
    el('lb-list').innerHTML = rows;
  }

  view().innerHTML = `<h2 class="section-title">🏆 Leaderboard</h2>
    <div class="tabs">
      <button class="tab active" id="tab-weekly">Weekly</button>
      <button class="tab" id="tab-all">All-Time</button>
    </div>
    <div id="lb-list"></div>`;
  el('tab-weekly').onclick = () => { tab = 'weekly'; el('tab-weekly').classList.add('active'); el('tab-all').classList.remove('active'); draw(); };
  el('tab-all').onclick = () => { tab = 'all'; el('tab-all').classList.add('active'); el('tab-weekly').classList.remove('active'); draw(); };
  draw();
  refreshHUD();
}

// =================== SHOP ===================
export function renderShop() {
  const st = S.getState();
  view().innerHTML = `<h2 class="section-title">🛒 StudyBuddy Shop</h2>
    <p class="section-sub">You have <strong style="color:var(--gold)">${st.coins} 🪙</strong>. Spend them wisely!</p>
    <div class="grid" id="shop-grid"></div>`;
  const grid = el('shop-grid');
  grid.innerHTML = SEED.SEED_SHOP.map((item) => {
    const owned = S.owns(item.id);
    const ownedNonConsumable = owned && ['theme', 'avatar'].includes(item.type);
    return `<div class="card shop-item">
      <div class="shop-icon">${item.icon}</div>
      <h3>${esc(item.name)}</h3>
      <div class="muted">${esc(item.description)}</div>
      ${ownedNonConsumable ? '<div class="owned-badge">✓ Owned</div>'
        : owned ? `<div class="owned-badge">Owned ×${st.inventory[item.id]}</div>` : ''}
      <button class="btn ${ownedNonConsumable ? 'btn-ghost' : 'btn-gold'}" data-id="${item.id}" ${ownedNonConsumable ? 'disabled' : ''}>
        ${ownedNonConsumable ? 'Equipped' : `<span class="shop-cost">🪙 ${item.cost}</span>`}
      </button>
    </div>`;
  }).join('');
  grid.querySelectorAll('button[data-id]').forEach((b) => b.onclick = () => {
    const item = SEED.SEED_SHOP.find((i) => i.id === b.dataset.id);
    const res = S.buyItem(item);
    if (!res.ok) return toast('❌ ' + res.reason);
    if (res.already) return toast('You already own this');
    toast(`✅ Bought ${item.name}!`);
    renderShop();
  });
  refreshHUD();
}

// =================== LIBRARY (docs) ===================
export async function renderLibrary() {
  view().innerHTML = `<h2 class="section-title">📚 Holy Grail Library</h2>
    <p class="section-sub">${CONFIG.LIBRARY_TOTAL.toLocaleString()} resources ingested by the Obital pipeline · the tutor cites these via RAG.</p>
    <div class="doc-search">
      <input id="doc-q" placeholder="Search the library…" />
      <button class="btn btn-primary" id="doc-go">Search</button>
    </div>
    <div id="doc-list"><p class="section-sub">Loading…</p></div>`;
  const list = el('doc-list');
  const draw = (docs) => {
    list.innerHTML = docs.length ? docs.map((d) =>
      `<div class="doc-item"><h4>${esc(d.title)}</h4><div class="muted">${d.chunks} chunks · id ${esc(d.id)}</div></div>`
    ).join('') : '<p class="section-sub">No documents found.</p>';
  };
  draw(await api.getDocs());
  el('doc-go').onclick = async () => {
    const q = el('doc-q').value.trim();
    if (!q) return;
    list.innerHTML = '<p class="section-sub">Searching…</p>';
    draw(await api.searchDocs(q));
  };
  el('doc-q').addEventListener('keydown', (e) => { if (e.key === 'Enter') el('doc-go').click(); });
  refreshHUD();
}

// =================== PROFILE ===================
export function renderProfile() {
  const st = S.getState();
  const r = S.rankInfo();
  const completed = S.completedCount();
  const badgeState = { ...st, completedCount: completed };

  // 26-week heatmap (last ~6 months)
  const cells = [];
  const today = new Date();
  for (let i = 26 * 7 - 1; i >= 0; i--) {
    const d = new Date(today); d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const n = st.activity[key] || 0;
    const lvl = n >= 3 ? 'heat-3' : n === 2 ? 'heat-2' : n === 1 ? 'heat-1' : '';
    cells.push(`<div class="heat-cell ${lvl}" title="${key}: ${n} levels"></div>`);
  }

  const avatar = S.owns('avatar-rocket') ? '🚀' : '🧑‍🚀';
  view().innerHTML = `
    <div class="profile-head">
      <div class="profile-avatar">${avatar}</div>
      <div>
        <h2 class="section-title" style="margin:0">${esc(st.username)}</h2>
        <p class="section-sub" style="margin:0">${r.name} · ${r.pct}% to next rank</p>
      </div>
    </div>
    <div class="stat-grid">
      <div class="stat-box"><div class="num">${st.coins}</div><div class="lbl">🪙 Coins</div></div>
      <div class="stat-box"><div class="num">${st.xp}</div><div class="lbl">⭐ XP</div></div>
      <div class="stat-box"><div class="num">${st.current_streak}</div><div class="lbl">🔥 Streak</div></div>
      <div class="stat-box"><div class="num">${completed}</div><div class="lbl">✅ Levels</div></div>
    </div>

    <h3>Study activity</h3>
    <div class="heatmap">${cells.join('')}</div>

    <h3>Achievements</h3>
    <div class="badge-grid">${SEED.BADGES.map((b) => {
      const unlocked = b.test(badgeState);
      return `<div class="badge ${unlocked ? '' : 'locked'}"><div class="b-ico">${b.icon}</div><div class="b-name">${esc(b.name)}</div></div>`;
    }).join('')}</div>

    <h3 style="margin-top:24px">Settings</h3>
    <div class="toggle-row">
      <span>🔊 Text-to-Speech</span>
      <label class="switch"><input type="checkbox" id="set-tts" ${st.settings.tts ? 'checked' : ''}><span class="slider"></span></label>
    </div>
    <div class="toggle-row">
      <span>🔠 Large Text</span>
      <label class="switch"><input type="checkbox" id="set-large" ${st.settings.largeText ? 'checked' : ''}><span class="slider"></span></label>
    </div>
    <div class="toggle-row">
      <span>⏩ TTS Speed</span>
      <select id="set-rate" style="background:var(--navy-2);color:var(--text);border-radius:10px;padding:8px;border:1px solid rgba(255,255,255,.12)">
        ${[0.75, 1, 1.25, 1.5, 2].map((v) => `<option value="${v}" ${st.settings.ttsRate === v ? 'selected' : ''}>${v}×</option>`).join('')}
      </select>
    </div>
    <button class="btn btn-ghost btn-block" id="btn-logout" style="margin-top:14px">Log out</button>
  `;

  el('set-tts').onchange = (e) => S.setSetting('tts', e.target.checked);
  el('set-large').onchange = (e) => { S.setSetting('largeText', e.target.checked); document.body.classList.toggle('large-text', e.target.checked); };
  el('set-rate').onchange = (e) => S.setSetting('ttsRate', parseFloat(e.target.value));
  el('btn-logout').onclick = () => { S.logout(); location.reload(); };
  refreshHUD();
}

// =================== DASHBOARD ===================
export function renderDashboard() {
  const st = S.getState();
  const r = S.rankInfo();
  const done = S.todayCount();
  const goal = st.dailyGoal || 3;
  const pct = Math.min(100, Math.round((done / goal) * 100));
  const completed = S.completedCount();

  view().innerHTML = `
    <div class="dash-grid">
      <div>
        <div class="dash-hero">
          <h2 class="section-title" style="margin:0">Good to see you, ${esc(st.username)} 👋</h2>
          <p class="section-sub">${r.name} · ${r.pct}% to next rank · ${api.backend.online ? '🟢 backend live' : '🟡 demo mode'}</p>
          <div class="goal-row">
            <span>🎯 Daily goal</span>
            <div class="goal-bar"><div class="goal-fill" style="width:${pct}%"></div></div>
            <strong>${done}/${goal}</strong>
          </div>
          <div class="goal-row">
            <span>⭐ Rank XP</span>
            <div class="goal-bar"><div class="goal-fill" style="width:${r.pct}%"></div></div>
            <strong>${st.xp}</strong>
          </div>
        </div>

        <h3 style="margin-top:18px">Jump back in</h3>
        <div class="quick-tiles" id="dash-tiles"></div>
      </div>

      <div>
        <div class="card">
          <h3>📊 Your stats</h3>
          <div class="goal-row"><span>🪙 Coins</span><strong style="margin-left:auto">${st.coins}</strong></div>
          <div class="goal-row"><span>🔥 Streak</span><strong style="margin-left:auto">${st.current_streak} days</strong></div>
          <div class="goal-row"><span>✅ Levels</span><strong style="margin-left:auto">${completed}</strong></div>
        </div>
        <h3 style="margin-top:16px">❓ FAQ</h3>
        <details class="faq-item"><summary>How does grounding work?</summary><p>The AI tutor retrieves Library chunks via RAG and cites them. With the backend offline it uses a clearly-labelled offline tutor.</p></details>
        <details class="faq-item"><summary>How do I earn StudyCoins?</summary><p>Complete levels (+10), keep a 7-day streak (+50 bonus), and rank in the weekly top-10.</p></details>
        <details class="faq-item"><summary>Is my data synced?</summary><p>Progress is saved locally now; the production path syncs to Azure SQL + Firebase.</p></details>
      </div>
    </div>`;

  const tiles = [
    { r: 'learn', i: '🗺️', t: 'Continue learning' },
    { r: 'chat', i: '🤖', t: 'Ask the tutor' },
    { r: 'studysets', i: '🧩', t: 'Generate a quiz' },
    { r: 'game', i: '⚔️', t: 'Start a Focus Raid' },
    { r: 'library', i: '📚', t: 'Browse Library' },
    { r: 'shop', i: '🛒', t: 'Visit shop' },
  ];
  el('dash-tiles').innerHTML = tiles.map((x) => `<button class="quick-tile" data-go="${x.r}"><span class="qt-ico">${x.i}</span>${x.t}</button>`).join('');
  el('dash-tiles').querySelectorAll('[data-go]').forEach((b) => b.onclick = () => go(b.dataset.go));

  // editable goal
  const goalRow = view().querySelector('.goal-row');
  goalRow.style.cursor = 'pointer';
  goalRow.title = 'Click to change daily goal';
  goalRow.onclick = () => {
    const v = parseInt(prompt('Daily goal (levels/day):', goal));
    if (v > 0) { S.setDailyGoal(v); renderDashboard(); }
  };
  refreshHUD();
}

// =================== STUDYBUDDY AI (chat tab) ===================
// Re-parents the floating chat panel into the view so the tab hosts the real chat.
export function renderChatTab() {
  setChatContext({ topic: 'General study help' });
  view().innerHTML = `<h2 class="section-title">🤖 StudyBuddy AI</h2>
    <p class="section-sub">RAG-grounded tutor via the Obital chat API. Toggle <strong>Library</strong> to cite sources.</p>
    <div class="chat-embed" id="chat-embed"></div>`;
  const host = el('chat-embed');
  const panel = el('chat-panel');
  panel.classList.remove('hidden');
  panel.classList.add('embedded');
  host.appendChild(panel);
  el('chat-fab').style.display = 'none';
  rehydrate();
  refreshHUD();
}

// Move the chat panel back to the body as a floating widget.
export function dockChat() {
  const panel = el('chat-panel');
  if (!panel) return;
  panel.classList.remove('embedded');
  panel.classList.add('hidden');
  el('app').appendChild(panel);
  el('chat-fab').style.display = '';
}

// =================== STUDY SETS (NotebookLM-style) ===================
export function renderStudySets() {
  view().innerHTML = `<h2 class="section-title">🧩 Study Set Generator
    <span class="status-badge status-progress">${STATUS_LABEL.progress}</span></h2>
    <p class="section-sub">NotebookLM-style quiz & flashcard generation from Library / your uploads (POST /api/study/generate).</p>
    <div class="gen-form">
      <input id="gen-topic" placeholder="Topic, e.g. Electromagnetic Induction" />
      <select id="gen-format"><option value="quiz">Quiz (MCQ)</option><option value="flashcard">Flashcards</option></select>
      <select id="gen-count">${[3,5,8].map((n)=>`<option>${n}</option>`).join('')}</select>
      <button class="btn btn-primary" id="gen-go">Generate</button>
    </div>
    <div id="gen-out"></div>`;
  el('gen-go').onclick = async () => {
    const topic = el('gen-topic').value.trim();
    if (!topic) return toast('Enter a topic first');
    const format = el('gen-format').value;
    const count = parseInt(el('gen-count').value);
    const out = el('gen-out');
    out.innerHTML = '<p class="section-sub">Generating…</p>';
    const { items, grounded } = await api.generateStudySet({ topic, format, count });
    out.innerHTML = `<div class="banner">${grounded ? '🟢 Generated from backend (grounded).' : '🟡 Offline sample — connect the backend for grounded, cited sets.'}</div>`;
    if (format === 'flashcard') {
      out.innerHTML += `<div class="grid">${items.map((c) => `<div class="card"><strong>${esc(c.front)}</strong><div class="muted" style="margin-top:8px">${esc(c.back)}</div></div>`).join('')}</div>`;
    } else {
      out.innerHTML += items.map((q, i) => `<div class="card" style="margin-bottom:10px">
        <strong>Q${i + 1}. ${esc(q.body)}</strong>
        ${q.options ? `<div style="margin-top:8px">${q.options.map((o) => `<div class="muted">• ${esc(o)}${o === q.answer ? ' ✅' : ''}</div>`).join('')}</div>` : `<div class="muted" style="margin-top:8px">Answer: ${esc(q.answer)}</div>`}
        ${q.explanation ? `<div class="explanation" style="margin-top:8px">${esc(q.explanation)}</div>` : ''}
      </div>`).join('');
    }
  };
  refreshHUD();
}

// =================== UPLOAD / PARSER ===================
export function renderUpload() {
  view().innerHTML = `<h2 class="section-title">📤 Upload &amp; Parse
    <span class="status-badge status-progress">${STATUS_LABEL.progress}</span></h2>
    <p class="section-sub">Upload PDF / PNG / JPG notes → text + vision extraction → chunk → embed → private to your account (POST /docs/upload).</p>
    <div class="dropzone" id="dz">
      <div class="dz-ico">📄</div>
      <p><strong>Drop a file here</strong> or click to browse</p>
      <p class="muted">PDF, PNG, JPG · max 10MB · stored with your user_id</p>
      <input type="file" id="dz-input" accept=".pdf,.png,.jpg,.jpeg" hidden />
    </div>
    <div class="upload-list" id="dz-list"></div>`;
  const dz = el('dz'), input = el('dz-input'), list = el('dz-list');
  dz.onclick = () => input.click();
  dz.ondragover = (e) => { e.preventDefault(); dz.classList.add('drag'); };
  dz.ondragleave = () => dz.classList.remove('drag');
  dz.ondrop = (e) => { e.preventDefault(); dz.classList.remove('drag'); handle(e.dataTransfer.files[0]); };
  input.onchange = () => handle(input.files[0]);
  async function handle(file) {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return toast('File exceeds 10MB');
    const row = document.createElement('div');
    row.className = 'upload-row';
    row.innerHTML = `<span>${/pdf$/i.test(file.name) ? '📕' : '🖼️'}</span><span>${esc(file.name)}</span><span class="u-status">Uploading…</span>`;
    list.prepend(row);
    const res = await api.uploadDoc(file);
    row.querySelector('.u-status').textContent = res.ok ? '✅ ' + res.message : '⚠️ ' + res.message;
  }
  refreshHUD();
}

// =================== AI NOTES (curated, backend) ===================
export function renderNotes() {
  view().innerHTML = `<h2 class="section-title">📝 Curated AI Notes
    <span class="status-badge status-backend">${STATUS_LABEL.backend}</span></h2>
    <div class="banner">AI-generated notes are produced from Library context and <strong>queued for approval</strong> before becoming shared resources — this stops weak/hallucinated notes from spreading.</div>
    <div class="gen-form">
      <input id="note-topic" placeholder="Generate a note on… e.g. Faraday's Law" />
      <button class="btn btn-primary" id="note-go">Generate draft</button>
    </div>
    <div id="note-out"></div>`;
  el('note-go').onclick = async () => {
    const topic = el('note-topic').value.trim();
    if (!topic) return toast('Enter a topic');
    const out = el('note-out');
    out.innerHTML = '<p class="section-sub">Drafting…</p>';
    const { text, grounded, sources } = await api.sendChat(`Write concise revision notes on ${topic} with key points and one worked example.`, { topic, useLibrary: true });
    out.innerHTML = `<div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <strong>${esc(topic)}</strong>
        <span class="status-badge status-progress">Pending approval</span>
      </div>
      <p style="margin-top:10px;white-space:pre-wrap">${esc(text)}</p>
      ${sources?.length ? `<div class="msg-sources">📎 ${sources.map((s)=>esc(typeof s==='string'?s:(s.title||'source'))).join(' · ')}</div>` : ''}
      <div class="banner" style="margin-top:12px">${grounded ? '🟢 Grounded draft.' : '🟡 Offline draft — connect the backend for grounded, cited notes.'} An admin must approve before this is searchable.</div>
    </div>`;
  };
  refreshHUD();
}

// =================== CONTRIBUTE (Azure ML, planned) ===================
export function renderContribute() {
  view().innerHTML = `<h2 class="section-title">☁️ Contribute
    <span class="status-badge status-planned">${STATUS_LABEL.planned}</span></h2>
    <div class="empty-state">
      <div class="es-ico">🛠️</div>
      <h3>Account-scoped contribution & Azure ML</h3>
      <p>Upload documents privately, parse & index them to <em>your</em> account only, then optionally promote them through moderation to the shared corpus.</p>
      <p>Future production path: Azure ML + Document Intelligence for scalable ingestion, analytics, and extraction quality.</p>
      <button class="btn btn-primary" id="contrib-upload">Go to Upload</button>
    </div>`;
  el('contrib-upload').onclick = () => go('upload');
  refreshHUD();
}

// =================== GAME (Focus Raid) ===================
let raidTimer = null;
export function renderGame() {
  const st = S.getState();
  view().innerHTML = `<h2 class="section-title">⚔️ Focus Raids</h2>
    <p class="section-sub">Pomodoro turned into a co-op boss battle. Damage is backend-owned (anti-cheat) in production.</p>
    <div class="raid-card">
      <div class="boss" id="boss">👹</div>
      <h3 id="boss-name">Procrastination Demon</h3>
      <div class="hp-bar"><div class="hp-fill" id="hp" style="width:100%"></div></div>
      <div id="hp-text" class="muted">HP 100 / 100</div>
      <div class="squad" id="squad"></div>
      <div class="raid-timer" id="timer">25:00</div>
      <div class="modal-actions" style="justify-content:center">
        <button class="btn btn-primary" id="raid-start">Start 25-min raid</button>
        <button class="btn btn-ghost" id="raid-leave" disabled>Leave</button>
      </div>
      <p class="muted" id="raid-note">Stay focused — each minute deals damage. Defeat the boss to earn StudyCoins.</p>
    </div>
    <h3 style="margin-top:20px">🎯 RAG Trivia Arena <span class="status-badge status-done">Done</span></h3>
    <p class="section-sub">Quick source-grounded questions on your break.</p>
    <button class="btn btn-gold" id="trivia">Play a trivia round</button>`;

  const squad = ['🧑‍🚀', S.owns('avatar-rocket') ? '🚀' : '🧑‍🎓', '👩‍🔬'];
  el('squad').innerHTML = squad.map((m) => `<div class="member">${m}</div>`).join('');

  let hp = 100, secs = 25 * 60, running = false;
  const hpEl = el('hp'), hpText = el('hp-text'), timerEl = el('timer');
  const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  el('raid-start').onclick = () => {
    if (running) return;
    running = true;
    el('raid-start').disabled = true; el('raid-leave').disabled = false;
    el('raid-note').textContent = '⚔️ Raid in progress — keep this tab focused!';
    // simulate the 60s loop (System Docs raid loop) sped up for demo: 1 tick/sec
    raidTimer = setInterval(() => {
      secs--; timerEl.textContent = fmt(secs);
      hp = Math.max(0, hp - 100 / (25 * 60) * 18); // demo damage rate
      hpEl.style.width = hp + '%'; hpText.textContent = `HP ${Math.ceil(hp)} / 100`;
      if (hp <= 0 || secs <= 0) finishRaid(hp <= 0);
    }, 1000);
  };
  el('raid-leave').onclick = () => { clearInterval(raidTimer); running = false; el('raid-start').disabled = false; el('raid-leave').disabled = true; el('raid-note').textContent = 'You left the raid. No reward.'; };
  function finishRaid(won) {
    clearInterval(raidTimer); running = false;
    el('raid-start').disabled = false; el('raid-leave').disabled = true;
    if (won) {
      el('boss').textContent = '💀'; confetti();
      const reward = 30; S.getState().coins += reward; S.save?.();
      el('raid-note').innerHTML = `🏆 Boss defeated! <strong>+${reward} 🪙</strong> awarded to the squad.`;
      coinFloat(window.innerWidth / 2, 200, `+${reward} 🪙`);
    } else {
      el('raid-note').textContent = '⏱️ Time up — boss survived. Try again!';
    }
    refreshHUD();
  }
  el('trivia').onclick = () => startLevelFromTrivia();
  refreshHUD();
}

async function startLevelFromTrivia() {
  const lvl = { id: 'trivia', level_number: '★', title: 'Trivia Arena', type: 'quiz', subject_id: 'curriculum' };
  setChatContext({ topic: 'Trivia' });
  const content = await api.getLevelContent({ ...lvl, id: 'ph-4' });
  // reuse the internal quiz runner
  runQuiz(lvl, content.questions || SEED.genericQuestions('General Knowledge'));
}

// =================== SOCIAL ===================
export function renderSocial() {
  const friends = [
    { name: 'QuantumQueen', a: '👑', online: true },
    { name: 'PyMaster', a: '🐍', online: true },
    { name: 'NewtonFan', a: '🍎', online: false },
    { name: 'CalcKing', a: '📐', online: false },
    { name: 'Graviton', a: '🌑', online: true },
  ];
  view().innerHTML = `<h2 class="section-title">👥 Social</h2>
    <p class="section-sub">See who's online, add study buddies, and pull them into a raid.</p>
    <div class="banner">Friends are study signals: invite online friends into a Focus Raid or compare ranks on the Leaderboard.</div>
    <div id="friends"></div>
    <button class="btn btn-ghost btn-block" id="add-friend" style="margin-top:10px">➕ Add friend</button>`;
  const draw = () => el('friends').innerHTML = friends.map((f, i) => `
    <div class="friend-row">
      <div class="lb-avatar">${f.a}</div>
      <div class="presence ${f.online ? 'online' : ''}"></div>
      <div class="friend-name">${esc(f.name)}</div>
      ${f.online ? `<button class="btn btn-primary" data-raid="${i}" style="padding:8px 12px">Invite to raid</button>` : '<span class="muted">offline</span>'}
    </div>`).join('');
  draw();
  el('friends').querySelectorAll('[data-raid]').forEach((b) => b.onclick = () => { toast('🎟️ Raid invite sent to ' + friends[b.dataset.raid].name); go('game'); });
  el('add-friend').onclick = () => { const n = prompt('Friend username:'); if (n) { friends.push({ name: n, a: '🙂', online: Math.random() > .5 }); draw(); el('friends').querySelectorAll('[data-raid]').forEach((b) => b.onclick = () => { toast('🎟️ Invite sent'); go('game'); }); } };
  refreshHUD();
}

// =================== AVATAR LOCKER ===================
export function renderAvatar() {
  const st = S.getState();
  const equippedRocket = S.owns('avatar-rocket');
  const cosmetics = {
    Outfits: [{ i: '🧑‍🚀', id: 'base', owned: true }, { i: '🚀', id: 'avatar-rocket', owned: equippedRocket }, { i: '🦸', id: 'hero', owned: false }, { i: '🧙', id: 'wizard', owned: false }],
    Pets: [{ i: '🐱', id: 'cat', owned: false }, { i: '🐉', id: 'dragon', owned: false }, { i: '🦉', id: 'owl', owned: false }],
    Themes: [{ i: '🌌', id: 'theme-space', owned: S.owns('theme-space') }, { i: '🌅', id: 'theme-dawn', owned: false }],
    Badges: [{ i: '🥇', id: 'gold', owned: (st.threeStars||0) > 0 }, { i: '🔥', id: 'streak', owned: (st.longest_streak||0) >= 7 }],
  };
  view().innerHTML = `<h2 class="section-title">🧑‍🚀 Avatar Locker</h2>
    <p class="section-sub">Preview and equip cosmetics — turn revision into a collectable progression loop.</p>
    <div class="locker">
      <div class="avatar-preview">
        <div class="avatar-big" id="av-big">${equippedRocket ? '🚀' : '🧑‍🚀'}</div>
        <h3>${esc(st.username)}</h3>
        <p class="muted">${S.rankInfo().name}</p>
      </div>
      <div>
        <div id="locker-cats"></div>
      </div>
    </div>`;
  el('locker-cats').innerHTML = Object.entries(cosmetics).map(([cat, items]) => `
    <h3>${cat}</h3>
    <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(76px,1fr));margin-bottom:14px">
      ${items.map((c) => `<div class="cosmetic ${c.owned ? '' : 'locked'} ${c.id==='avatar-rocket'&&equippedRocket?'equipped':''}" data-c="${c.i}" data-owned="${c.owned}" title="${c.owned ? 'Equip' : 'Locked — buy in Shop'}">${c.i}</div>`).join('')}
    </div>`).join('');
  el('locker-cats').querySelectorAll('.cosmetic').forEach((b) => b.onclick = () => {
    if (b.dataset.owned === 'true') { el('av-big').textContent = b.dataset.c; toast('Equipped ' + b.dataset.c); }
    else { toast('🔒 Buy this in the Shop first'); go('shop'); }
  });
  refreshHUD();
}

export function resetMap() { MAP = null; activeSubject = null; }
