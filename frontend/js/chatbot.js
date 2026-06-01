// "Holy Tutor" chatbot — routes ALL chat through the centralised API system
// (api.sendChat -> Obital /chat/sessions, RAG-grounded). Works as a floating
// panel and is embeddable as the "StudyBuddy AI" tab. Offline tutor fallback.
import * as api from './api.js';
import { speakNow, ttsSupported } from './tts.js';

const el = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mdInline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');

let context = { topic: null, levelId: null, useLibrary: true };
const history = []; // {role, text}

export function setChatContext(ctx) {
  context = { ...context, ...ctx };
  const c = el('chat-context');
  if (c) c.textContent = 'Discussing: ' + (context.topic || 'General');
}

export function initChatbot() {
  el('chat-fab').onclick = () => toggle(true);
  el('chat-close').onclick = () => toggle(false);
  el('chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = el('chat-input');
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    send(text);
  });
  el('chat-lib-toggle')?.addEventListener('change', (e) => { context.useLibrary = e.target.checked; });
  document.querySelectorAll('.quick-reply').forEach((b) => b.onclick = () => send(b.textContent));
  if (!history.length) addMsg('bot', "Hi! I'm your Holy Tutor 🤖. Ask me to explain a concept, show an example, or analyse a mistake. I cite Library sources when the Obital backend is connected.", { greet: true });
}

export function openChat(prefill) {
  toggle(true);
  if (prefill) send(prefill);
}

function toggle(open) {
  el('chat-panel').classList.toggle('hidden', !open);
  if (open) el('chat-input')?.focus();
}

function addMsg(role, text, opts = {}) {
  if (!opts.replay) history.push({ role, text });
  const box = el('chat-messages');
  if (!box) return null;
  const wrap = document.createElement('div');
  wrap.className = `msg ${role}`;
  wrap.innerHTML = mdInline(text);
  if (opts.sources?.length) {
    const s = document.createElement('div');
    s.className = 'msg-sources';
    s.innerHTML = '📎 ' + opts.sources.slice(0, 5).map((x) =>
      esc(typeof x === 'string' ? x : (x.title || x.source || x.doc_id || 'source'))).join(' · ');
    wrap.appendChild(s);
  }
  if (role === 'bot' && !opts.greet) {
    const tag = document.createElement('span');
    tag.className = 'ground-tag ' + (opts.grounded ? 'on' : 'off');
    tag.textContent = opts.grounded ? '● grounded' : '○ offline';
    wrap.appendChild(tag);
  }
  if (role === 'bot' && ttsSupported) {
    const tts = document.createElement('button');
    tts.className = 'tts-btn'; tts.textContent = '🔊';
    tts.title = 'Read aloud';
    tts.onclick = () => speakNow(text);
    wrap.appendChild(tts);
  }
  box.appendChild(wrap);
  box.scrollTop = box.scrollHeight;
  return wrap;
}

// Re-render history into a (possibly fresh) #chat-messages container — used
// when the chat is embedded into the StudyBuddy AI tab and back.
export function rehydrate() {
  const box = el('chat-messages');
  if (!box) return;
  box.innerHTML = '';
  history.forEach((m) => addMsg(m.role, m.text, { replay: true, greet: m.role === 'bot' && m === history[0] }));
}

async function send(text) {
  addMsg('user', text);
  const typing = addMsg('bot', '…', { replay: true });
  typing.classList.add('typing');
  try {
    const { text: reply, grounded, sources } = await api.sendChat(text, context);
    typing.remove();
    addMsg('bot', reply, { grounded, sources });
  } catch (e) {
    typing.remove();
    addMsg('bot', '⚠️ Sorry, I had trouble responding. ' + e.message, { grounded: false });
  }
}
