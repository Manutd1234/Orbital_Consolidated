// Obital backend integration layer.
// Endpoints per System Documentation §10.2:
//   GET  /health
//   GET  /lessons              GET /lessons/{id}
//   GET  /docs   /docs/{id}    GET /docs/search?q=
//   POST /docs/upload
//   POST /chat/sessions        POST /chat/sessions/{id}/messages   GET /chat/sessions/{id}
//
// Every method normalizes the (loosely-specified) backend payloads into the shapes
// the UI expects, and falls back to seed data if the backend is offline.

import { CONFIG } from './config.js';
import * as SEED from './seed.js';

export const backend = { online: false, lastError: null };

async function req(path, opts = {}, timeout = 8000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(CONFIG.API_BASE + path, {
      ...opts,
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const ct = res.headers.get('content-type') || '';
    return ct.includes('application/json') ? res.json() : res.text();
  } finally {
    clearTimeout(t);
  }
}

export async function checkHealth() {
  try {
    await req('/health', {}, CONFIG.HEALTH_TIMEOUT_MS);
    backend.online = true;
    backend.lastError = null;
  } catch (e) {
    backend.online = false;
    backend.lastError = e.message;
  }
  return backend.online;
}

// ---- helpers to dig values out of unknown JSON shapes ----
const pick = (o, keys, dflt) => {
  for (const k of keys) if (o && o[k] != null) return o[k];
  return dflt;
};
const asArray = (d) => (Array.isArray(d) ? d : d?.items || d?.results || d?.lessons || d?.docs || d?.data || []);

// ---------- LESSONS -> level map ----------
export async function getLessons() {
  if (!backend.online) return seededLevels();
  try {
    const data = await req('/lessons');
    const lessons = asArray(data);
    if (!lessons.length) return seededLevels();
    // Group lessons into a single "Curriculum" subject for the level map
    const levels = lessons.map((l, i) => ({
      id: String(pick(l, ['id', 'lesson_id', 'slug'], i)),
      subject_id: 'curriculum',
      level_number: i + 1,
      type: 'quiz',
      title: pick(l, ['title', 'name', 'topic'], `Lesson ${i + 1}`),
    }));
    return {
      subjects: [{ id: 'curriculum', name: 'Curriculum', icon: '📖' }],
      levels: { curriculum: levels },
    };
  } catch (e) {
    backend.online = false;
    return seededLevels();
  }
}

function seededLevels() {
  return { subjects: SEED.SEED_SUBJECTS, levels: SEED.SEED_LEVELS };
}

// ---------- LESSON DETAIL -> questions / flashcards ----------
export async function getLevelContent(level) {
  // Seed-backed levels short-circuit to local content
  const seedQ = SEED.SEED_QUESTIONS[level.id];
  const seedF = SEED.SEED_FLASHCARDS[level.id];
  if (level.type === 'flashcard' && seedF) return { type: 'flashcard', cards: seedF };
  if (seedQ) return { type: 'quiz', questions: seedQ };

  if (backend.online && level.subject_id === 'curriculum') {
    try {
      const data = await req(`/lessons/${encodeURIComponent(level.id)}`);
      const qs = normalizeQuestions(data);
      if (qs.length) return { type: 'quiz', questions: qs };
    } catch (_) { /* fall through */ }
  }
  if (level.type === 'flashcard') return { type: 'flashcard', cards: SEED.SEED_FLASHCARDS['py-3'] };
  return { type: 'quiz', questions: SEED.genericQuestions(level.title) };
}

function normalizeQuestions(data) {
  // lessons/{id} may expose quiz schemas / qa pairs in many shapes
  let raw = data?.questions || data?.quiz || data?.qa || data?.qa_pairs || data?.items || [];
  if (data?.quiz?.questions) raw = data.quiz.questions;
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
    // open-ended / no options -> render as a flip "reveal answer" card style mcq
    return { id: `q${i}`, type: 'open', body, answer: String(answer), explanation };
  });
}

function shuffle(a) {
  const arr = [...a];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ---------- DOCS ----------
export async function getDocs() {
  if (!backend.online) return SEED.SEED_DOCS;
  try {
    const data = await req('/docs');
    const docs = asArray(data);
    if (!docs.length) return SEED.SEED_DOCS;
    return docs.map((d, i) => ({
      id: String(pick(d, ['id', 'doc_id'], i)),
      title: pick(d, ['title', 'name', 'filename', 'source'], `Document ${i + 1}`),
      chunks: pick(d, ['chunks', 'chunk_count', 'num_chunks'], '—'),
    }));
  } catch (_) {
    return SEED.SEED_DOCS;
  }
}

export async function searchDocs(q) {
  if (!backend.online) {
    return SEED.SEED_DOCS.filter((d) => d.title.toLowerCase().includes(q.toLowerCase()));
  }
  try {
    const data = await req(`/docs/search?q=${encodeURIComponent(q)}`);
    const docs = asArray(data);
    return docs.map((d, i) => ({
      id: String(pick(d, ['id', 'doc_id'], i)),
      title: pick(d, ['title', 'name', 'snippet', 'text'], `Result ${i + 1}`),
      chunks: pick(d, ['chunks', 'score'], '—'),
    }));
  } catch (_) {
    return [];
  }
}

// ---------- CHAT ----------
let sessionId = null;

export async function ensureSession() {
  if (!backend.online) return null;
  if (sessionId) return sessionId;
  try {
    const data = await req('/chat/sessions', { method: 'POST', body: JSON.stringify({ account_id: CONFIG.ACCOUNT_ID }) });
    sessionId = pick(data, ['session_id', 'id'], null);
    return sessionId;
  } catch (_) {
    return null;
  }
}

export async function sendChat(message, context) {
  if (backend.online) {
    const sid = await ensureSession();
    if (sid) {
      try {
        const data = await req(`/chat/sessions/${encodeURIComponent(sid)}/messages`, {
          method: 'POST',
          body: JSON.stringify({ message, context, account_id: CONFIG.ACCOUNT_ID }),
        }, 20000);
        const reply = pick(data, ['reply', 'response', 'message', 'output', 'content', 'text'], null);
        if (reply) return typeof reply === 'string' ? reply : JSON.stringify(reply);
        if (typeof data === 'string') return data;
      } catch (e) {
        return `⚠️ Backend chat error (${e.message}). Falling back to offline tutor.\n\n` + offlineTutor(message, context);
      }
    }
  }
  return offlineTutor(message, context);
}

// Lightweight offline "Holy Tutor" so the chat works without a backend.
function offlineTutor(message, context) {
  const topic = context?.topic ? ` on **${context.topic}**` : '';
  const m = message.toLowerCase();
  if (m.includes('why') && m.includes('wrong')) {
    return `Great question. A wrong answer usually means a small concept gap${topic}. Re-read the explanation shown after the question, identify the one keyword you missed, then try a similar question. Want an example?`;
  }
  if (m.includes('example')) {
    return `Here's a worked example${topic}:\n\n1. Identify what's given.\n2. Pick the relevant formula or rule.\n3. Substitute carefully and simplify.\n\n(Connect the Obital backend for syllabus-grounded, RAG-cited answers.)`;
  }
  if (m.includes('explain')) {
    return `Let's break it down${topic}. Think of it as one core idea plus a couple of supporting rules. Master the core idea first, then the edge cases follow. Ask me "show me an example" to see it in action.`;
  }
  return `I'm your offline study tutor${topic}. I can explain concepts, give examples, or analyse mistakes. Start the Obital backend (port 8000) for syllabus-grounded answers with citations.`;
}
