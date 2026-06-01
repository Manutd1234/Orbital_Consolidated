// ============================================================================
//  CENTRALISED API SYSTEM
//  Single source of truth for ALL backend calls (Obital FastAPI + future
//  StudyBuddy /api routes). Every feature — chat, lessons, docs, study-set
//  generation, uploads — goes through this module. The Obital backend is the
//  authoritative integration; endpoints follow System Documentation §10.2.
// ============================================================================

import { CONFIG } from './config.js';
import * as SEED from './seed.js';

export const backend = { online: false, lastError: null, mode: 'demo' };

// optional bearer token (production JWT path); attached to every request
let authToken = null;
export function setAuthToken(t) { authToken = t; }

function headers(extra = {}) {
  const h = { 'Content-Type': 'application/json', ...extra };
  if (authToken) h['Authorization'] = 'Bearer ' + authToken;
  return h;
}

// Low-level request with timeout. Returns parsed JSON, or raw text, or a Response
// (when caller wants the stream).
async function request(path, { method = 'GET', body, timeout = 8000, raw = false } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(CONFIG.API_BASE + path, {
      method,
      signal: ctrl.signal,
      headers: headers(),
      body: body != null ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (raw) return res;
    const ct = res.headers.get('content-type') || '';
    return ct.includes('application/json') ? res.json() : res.text();
  } finally {
    clearTimeout(timer);
  }
}

export async function checkHealth() {
  try {
    await request('/health', { timeout: CONFIG.HEALTH_TIMEOUT_MS });
    backend.online = true; backend.mode = 'live'; backend.lastError = null;
  } catch (e) {
    backend.online = false; backend.mode = 'demo'; backend.lastError = e.message;
  }
  return backend.online;
}

// ---- shape helpers (backend payloads are loosely specified) ----
const pick = (o, keys, dflt) => { for (const k of keys) if (o && o[k] != null) return o[k]; return dflt; };
const asArray = (d) => Array.isArray(d) ? d
  : d?.items || d?.results || d?.lessons || d?.docs || d?.documents || d?.messages || d?.data || [];
function shuffle(a) { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; }

// ============================ LESSONS / LEVEL MAP ===========================
export async function getLessons() {
  if (!backend.online) return { subjects: SEED.SEED_SUBJECTS, levels: SEED.SEED_LEVELS };
  try {
    const lessons = asArray(await request('/lessons'));
    if (!lessons.length) return { subjects: SEED.SEED_SUBJECTS, levels: SEED.SEED_LEVELS };
    const levels = lessons.map((l, i) => ({
      id: String(pick(l, ['id', 'lesson_id', 'slug'], i)),
      subject_id: 'curriculum', level_number: i + 1, type: 'quiz',
      title: pick(l, ['title', 'name', 'topic'], `Lesson ${i + 1}`),
    }));
    return { subjects: [{ id: 'curriculum', name: 'Curriculum', icon: '📖' }], levels: { curriculum: levels } };
  } catch { backend.online = false; return { subjects: SEED.SEED_SUBJECTS, levels: SEED.SEED_LEVELS }; }
}

export async function getLevelContent(level) {
  const seedQ = SEED.SEED_QUESTIONS[level.id];
  const seedF = SEED.SEED_FLASHCARDS[level.id];
  if (level.type === 'flashcard' && seedF) return { type: 'flashcard', cards: seedF };
  if (seedQ) return { type: 'quiz', questions: seedQ };
  if (backend.online && level.subject_id === 'curriculum') {
    try {
      const qs = normalizeQuestions(await request(`/lessons/${encodeURIComponent(level.id)}`));
      if (qs.length) return { type: 'quiz', questions: qs };
    } catch { /* fall through */ }
  }
  if (level.type === 'flashcard') return { type: 'flashcard', cards: SEED.SEED_FLASHCARDS['py-3'] };
  return { type: 'quiz', questions: SEED.genericQuestions(level.title) };
}

function normalizeQuestions(data) {
  let raw = data?.questions || data?.quiz?.questions || data?.quiz || data?.qa || data?.qa_pairs || data?.items || [];
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 8).map((q, i) => {
    const body = pick(q, ['body', 'question', 'prompt', 'q', 'text'], `Question ${i + 1}`);
    const answer = pick(q, ['answer', 'correct', 'correct_answer', 'a', 'gold'], '');
    let options = pick(q, ['options', 'choices', 'distractors'], null);
    const explanation = pick(q, ['explanation', 'rationale', 'why', 'feedback'], '');
    if (Array.isArray(options) && options.length) {
      if (!options.includes(answer) && answer) options = [...options, answer];
      return { id: `q${i}`, type: 'mcq', body, options: shuffle(options), answer, explanation };
    }
    return { id: `q${i}`, type: 'open', body, answer: String(answer), explanation };
  });
}

// =============================== DOCS / LIBRARY =============================
export async function getDocs() {
  if (!backend.online) return SEED.SEED_DOCS;
  try {
    const docs = asArray(await request('/docs'));
    if (!docs.length) return SEED.SEED_DOCS;
    return docs.map((d, i) => ({
      id: String(pick(d, ['id', 'doc_id'], i)),
      title: pick(d, ['title', 'name', 'filename', 'source'], `Document ${i + 1}`),
      chunks: pick(d, ['chunks', 'chunk_count', 'num_chunks'], '—'),
    }));
  } catch { return SEED.SEED_DOCS; }
}

export async function searchDocs(q) {
  if (!backend.online) return SEED.SEED_DOCS.filter((d) => d.title.toLowerCase().includes(q.toLowerCase()));
  try {
    const docs = asArray(await request(`/docs/search?q=${encodeURIComponent(q)}`));
    return docs.map((d, i) => ({
      id: String(pick(d, ['id', 'doc_id'], i)),
      title: pick(d, ['title', 'name', 'snippet', 'text'], `Result ${i + 1}`),
      chunks: pick(d, ['chunks', 'score'], '—'),
    }));
  } catch { return []; }
}

// document upload (POST /docs/upload) — multipart. Returns {ok, message}.
export async function uploadDoc(file) {
  if (!backend.online) return { ok: false, message: 'Backend offline — upload needs the Obital API running.' };
  try {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('account_id', CONFIG.ACCOUNT_ID);
    const res = await fetch(CONFIG.API_BASE + '/docs/upload', {
      method: 'POST',
      headers: authToken ? { Authorization: 'Bearer ' + authToken } : {},
      body: fd,
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return { ok: true, message: 'Uploaded & queued for ingestion.' };
  } catch (e) { return { ok: false, message: 'Upload failed: ' + e.message }; }
}

// ============================ CHAT (Obital sessions) ========================
//  Lifecycle per System Docs §10.2:
//    POST /chat/sessions                       -> { session_id }
//    POST /chat/sessions/{id}/messages         -> streams processed output
//    GET  /chat/sessions/{id}                  -> full interaction history
//  This client manages the session, handles JSON / plain-text / streamed
//  replies, and falls back to reading history if the POST body is empty.
let sessionId = null;

export async function ensureSession() {
  if (!backend.online) return null;
  if (sessionId) return sessionId;
  try {
    const data = await request('/chat/sessions', { method: 'POST', body: { account_id: CONFIG.ACCOUNT_ID } });
    sessionId = pick(data, ['session_id', 'id', 'sessionId'], null);
    return sessionId;
  } catch { return null; }
}

export function resetSession() { sessionId = null; }

// Extract the assistant's reply text from any reasonable shape.
function extractReply(data) {
  if (data == null) return null;
  if (typeof data === 'string') return data.trim() || null;
  const direct = pick(data, ['reply', 'response', 'message', 'output', 'content', 'text', 'answer'], null);
  if (typeof direct === 'string') return direct;
  if (direct && typeof direct === 'object') return pick(direct, ['content', 'text'], JSON.stringify(direct));
  // message arrays (history-style)
  const arr = asArray(data);
  if (arr.length) {
    const assistant = [...arr].reverse().find((m) => /assistant|bot|ai/i.test(pick(m, ['role', 'sender', 'type'], '')));
    const m = assistant || arr[arr.length - 1];
    return pick(m, ['content', 'text', 'message'], null);
  }
  return null;
}

// Read a streamed (text/event-stream or chunked) response into one string.
async function readStream(res) {
  const reader = res.body?.getReader();
  if (!reader) return (await res.text()).trim() || null;
  const dec = new TextDecoder();
  let buf = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
  }
  // strip common SSE "data:" framing if present
  if (/^data:/m.test(buf)) {
    buf = buf.split(/\n/).filter((l) => l.startsWith('data:')).map((l) => l.replace(/^data:\s?/, '')).join('');
    try { const j = JSON.parse(buf); return extractReply(j) || buf; } catch { /* plain */ }
  }
  return buf.trim() || null;
}

// High-level: send a message, return grounded reply { text, grounded, sources }.
export async function sendChat(message, context = {}) {
  if (backend.online) {
    const sid = await ensureSession();
    if (sid) {
      try {
        const res = await request(`/chat/sessions/${encodeURIComponent(sid)}/messages`, {
          method: 'POST',
          timeout: CONFIG.CHAT_TIMEOUT_MS,
          raw: true,
          body: { message, context, account_id: CONFIG.ACCOUNT_ID, use_library: context.useLibrary !== false },
        });
        const ct = res.headers.get('content-type') || '';
        let reply, payload;
        if (ct.includes('application/json')) { payload = await res.json(); reply = extractReply(payload); }
        else { reply = await readStream(res); }
        // fallback: if the POST didn't return the text, pull it from history
        if (!reply) {
          try { reply = extractReply(await request(`/chat/sessions/${encodeURIComponent(sid)}`)); } catch { /* ignore */ }
        }
        if (reply) {
          const sources = payload ? pick(payload, ['sources', 'citations', 'chunks'], []) : [];
          return { text: reply, grounded: true, sources: Array.isArray(sources) ? sources : [] };
        }
        return { text: '⚠️ The tutor returned an empty response. Try rephrasing.', grounded: true, sources: [] };
      } catch (e) {
        return { text: `⚠️ Couldn't reach the Obital chat API (${e.message}). Using offline tutor.\n\n` + offlineTutor(message, context), grounded: false, sources: [] };
      }
    }
  }
  return { text: offlineTutor(message, context), grounded: false, sources: [] };
}

// Lightweight offline "Holy Tutor" fallback so chat is usable without a backend.
function offlineTutor(message, context) {
  const topic = context?.topic ? ` on **${context.topic}**` : '';
  const m = message.toLowerCase();
  if (m.includes('why') && m.includes('wrong'))
    return `A wrong answer usually means one small concept gap${topic}. Re-read the explanation, find the keyword you missed, then try a similar question. Want a worked example?`;
  if (m.includes('example'))
    return `Worked example${topic}:\n1. Identify what's given.\n2. Pick the relevant rule/formula.\n3. Substitute carefully and simplify.\n\n(Start the Obital backend for syllabus-grounded answers with citations.)`;
  if (m.includes('explain'))
    return `Let's break it down${topic}: one core idea plus a couple of supporting rules. Master the core idea first — edge cases follow. Ask "show me an example" to see it applied.`;
  return `I'm your offline study tutor${topic}. I can explain concepts, give examples, or analyse mistakes. Connect the Obital backend (port 8000) for RAG-grounded answers with source citations.`;
}

// ===================== STUDY SETS (NotebookLM-style) =======================
//  Tries POST /api/study/generate (poster contract) then falls back to a
//  local generator built from level/library content.
export async function generateStudySet({ topic, format = 'quiz', count = 5 }) {
  if (backend.online) {
    try {
      const data = await request('/api/study/generate', {
        method: 'POST', timeout: CONFIG.CHAT_TIMEOUT_MS,
        body: { topic, format, count, account_id: CONFIG.ACCOUNT_ID },
      });
      const items = normalizeQuestions(data);
      if (items.length) return { items, grounded: true };
    } catch { /* fall back */ }
  }
  // local fallback generator
  if (format === 'flashcard') {
    return { items: [
      { front: `Define: ${topic}`, back: `${topic} is a core concept in this subject. Connect the backend for grounded notes.` },
      { front: `Why does ${topic} matter?`, back: `It underpins later topics and appears frequently in assessments.` },
    ], grounded: false };
  }
  return { items: SEED.genericQuestions(topic), grounded: false };
}
