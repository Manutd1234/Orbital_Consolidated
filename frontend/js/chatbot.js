// "Holy Tutor" chatbot widget — integrates with Obital /chat/sessions (api.sendChat),
// with an offline tutor fallback. Includes per-message TTS (PRD Feature 5.3 + 6.1).
import * as api from './api.js';
import { speakNow, ttsSupported } from './tts.js';

const el = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let context = { topic: null, levelId: null };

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
  document.querySelectorAll('.quick-reply').forEach((b) =>
    b.onclick = () => send(b.textContent));

  // greeting
  addMsg('bot', "Hi! I'm your Holy Tutor 🤖. Ask me to explain a concept, show an example, or tell you why an answer was wrong.");
}

export function openChat(prefill) {
  toggle(true);
  if (prefill) send(prefill);
}

function toggle(open) {
  el('chat-panel').classList.toggle('hidden', !open);
  if (open) el('chat-input').focus();
}

function addMsg(role, text) {
  const wrap = document.createElement('div');
  wrap.className = `msg ${role}`;
  wrap.innerHTML = esc(text);
  if (role === 'bot' && ttsSupported) {
    const tts = document.createElement('button');
    tts.className = 'tts-btn';
    tts.textContent = '🔊 Listen';
    tts.onclick = () => speakNow(text);
    wrap.appendChild(document.createElement('br'));
    wrap.appendChild(tts);
  }
  const box = el('chat-messages');
  box.appendChild(wrap);
  box.scrollTop = box.scrollHeight;
  return wrap;
}

async function send(text) {
  addMsg('user', text);
  const typing = addMsg('bot', '…');
  typing.classList.add('typing');
  try {
    const reply = await api.sendChat(text, context);
    typing.remove();
    addMsg('bot', reply);
  } catch (e) {
    typing.remove();
    addMsg('bot', '⚠️ Sorry, I had trouble responding. ' + e.message);
  }
}
