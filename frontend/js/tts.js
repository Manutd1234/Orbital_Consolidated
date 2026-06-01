// Text-to-Speech via the Web Speech API (PRD Feature 6.1).
import { getState } from './state.js';

export const ttsSupported = 'speechSynthesis' in window;

export function speak(text) {
  if (!ttsSupported) return false;
  const s = getState().settings;
  if (!s.tts) return false;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = s.ttsRate || 1;
    // Prefer a Singapore / British English voice if available
    const voices = window.speechSynthesis.getVoices();
    const pref = voices.find((v) => /en-SG|Singapore/i.test(v.lang + v.name)) ||
                 voices.find((v) => /en-GB/i.test(v.lang)) ||
                 voices.find((v) => /^en/i.test(v.lang));
    if (pref) u.voice = pref;
    window.speechSynthesis.speak(u);
    return true;
  } catch {
    return false;
  }
}

// Force-speak ignoring the toggle (used by per-message TTS button).
export function speakNow(text, rate) {
  if (!ttsSupported) return false;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = rate || getState().settings.ttsRate || 1;
  window.speechSynthesis.speak(u);
  return true;
}

export function stopSpeaking() {
  if (ttsSupported) window.speechSynthesis.cancel();
}
