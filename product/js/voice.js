// Voice: text-to-speech for help and narration, speech recognition for
// following the reader, and a simulated reader for demos. All three expose
// the same small surface so screens never care which one is running.

import { getLang } from './i18n.js';
import { simulatePage } from '../engine/simulate.js';
import { openMic } from './mic.js';
import { localSpeechSupported, localSpeechState, installLocalSpeech, createLocalRecognizer } from './speech-local.js';

// ---- text to speech ---------------------------------------------------------
const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
let voices = [];
function loadVoices() { voices = synth ? synth.getVoices() : []; }
if (synth) { loadVoices(); synth.onvoiceschanged = loadVoices; }

const PREFERRED = {
  en: [/Samantha/i, /Google US English/i, /Aria.*Natural/i, /Jenny.*Natural/i, /Natural/i, /en-US/i],
  es: [/Paulina/i, /Monica/i, /Google español de Estados Unidos/i, /Google español/i, /Natural/i, /es-(US|MX)/i, /es-/i],
};
function pickVoice(lang) {
  const list = voices.filter(v => v.lang && v.lang.toLowerCase().startsWith(lang));
  for (const re of PREFERRED[lang] || []) { const v = list.find(x => re.test(x.name) || re.test(x.lang)); if (v) return v; }
  return list[0] || null;
}

export const ttsAvailable = () => !!synth;
export function stopSpeaking() { try { synth && synth.cancel(); } catch { /* ignore */ } }

/**
 * Speak text. Resolves when finished (or immediately if TTS is unavailable).
 * opts: {lang, rate, onWord(charIndex)} — onWord fires on word boundaries where supported.
 */
// "Read-aloud speed" in Settings: 'slow' makes every spoken line a little slower.
let rateScale = 1;
export const setSpeechPace = pace => { rateScale = pace === 'slow' ? 0.8 : 1; };

export function speak(text, { lang = getLang(), rate: baseRate = 0.92, pitch = 1, onWord, interrupt = true } = {}) {
  const rate = baseRate * rateScale;
  return new Promise(resolve => {
    if (!synth || !text) return resolve();
    if (interrupt) stopSpeaking();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice(lang);
    if (v) u.voice = v;
    u.lang = v?.lang || (lang === 'es' ? 'es-US' : 'en-US');
    u.rate = rate; u.pitch = pitch;
    if (onWord) u.onboundary = e => { if (e.name === 'word' || e.name === undefined) onWord(e.charIndex); };
    u.onend = () => resolve();
    u.onerror = () => resolve();
    synth.speak(u);
    // Some engines never fire onend if interrupted; don't hang the UI.
    setTimeout(resolve, Math.max(2500, text.length * 140 / rate));
  });
}

/** Say a story word clearly: once slowly, once at normal speed. */
export async function sayWord(word, { twice = false } = {}) {
  await speak(word, { lang: 'en', rate: 0.7 });
  if (twice) await speak(word, { lang: 'en', rate: 0.95, interrupt: false });
}

/**
 * Read a page aloud with word-by-word highlighting (the "Listen" model read).
 * Uses boundary events when the engine provides them; otherwise paces
 * highlights by word length so the experience is the same everywhere.
 */
export function readAloud(words, { onWord, rate = 0.85 } = {}) {
  let cancelled = false;
  const text = words.map(w => w.text).join(' ');
  const starts = [];
  let pos = 0;
  for (const w of words) { starts.push(pos); pos += w.text.length + 1; }
  let gotBoundary = false;
  const promise = new Promise(async resolve => {
    if (!synth) {
      for (let i = 0; i < words.length && !cancelled; i++) { onWord?.(i); await wait(260 + words[i].text.length * 70); }
      return resolve();
    }
    let timerIdx = 0;
    const timer = setInterval(() => {
      if (gotBoundary || cancelled) return clearInterval(timer);
      if (timerIdx < words.length) onWord?.(timerIdx++);
    }, 420 / (rate * rateScale));
    await speak(text, {
      lang: 'en', rate,
      onWord: ci => { gotBoundary = true; const i = starts.findLastIndex(s => s <= ci); if (i >= 0) onWord?.(i); },
    });
    clearInterval(timer);
    resolve();
  });
  return { promise, cancel() { cancelled = true; stopSpeaking(); } };
}

const wait = ms => new Promise(r => setTimeout(r, ms));

// ---- speech recognition -----------------------------------------------------
// The iPhone app never uses an online speech service: only private listening, or tapping.
const SR = typeof window !== 'undefined' && !window.Capacitor?.isNativePlatform?.() ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
export const recognitionAvailable = () => !!SR;

// ---- private listening -----------------------------------------------------
// Some browsers can now turn speech into words on the phone itself, after a
// one-time download of a speech pack. When they can, Hearth uses that, and the
// sound of the parent's voice never leaves the phone. When they can't, the
// browser's online speech service is used only if the parent has said yes.
//   'on'           ready: listening happens on this phone
//   'download'     this phone can do it after a one-time download
//   'downloading'  the download is happening now
//   'none'         this browser can't listen on the phone (yet)
const statuses = new Map();   // lang → status
const pending = new Map();    // lang → promise
// Asking is safe in Google Chrome, which ships the on-device speech service. Some other
// builds of the same engine have the question but not the service, and asking can crash
// the page there, so Hearth only asks Chrome. And if asking ever did crash on this phone,
// it doesn't ask again until the browser updates.
const brands = typeof navigator !== 'undefined' ? navigator.userAgentData?.brands || [] : [];
const CHROME = brands.find(b => b.brand === 'Google Chrome');
const PROBE = 'hearth.listen.probe';
const CAN_ASK = !!(SR && CHROME && typeof SR.available === 'function' && 'processLocally' in SR.prototype && probeIsSafe());

function probeIsSafe() {
  try {
    const last = localStorage.getItem(PROBE) || '';
    const [state, version] = last.split(':');
    if (state === 'pending' || state === 'crashed') {
      if (version === CHROME.version) { localStorage.setItem(PROBE, `crashed:${version}`); return false; }
    }
  } catch { /* storage blocked: asking is still fine */ }
  return true;
}
function probeMark(state) { try { if (state) localStorage.setItem(PROBE, `${state}:${CHROME.version}`); else localStorage.removeItem(PROBE); } catch { /* ignore */ } }

export function checkListening(lang = 'en-US', { fresh = false } = {}) {
  if (!CAN_ASK) { statuses.set(lang, 'none'); return Promise.resolve('none'); }
  if (!fresh && pending.has(lang)) return pending.get(lang);
  const ask = (async () => {
    probeMark('pending');
    try {
      const a = await Promise.race([
        SR.available({ langs: [lang], processLocally: true }),
        new Promise(r => setTimeout(() => r('timeout'), 4000)),
      ]);
      return a === 'available' ? 'on' : a === 'downloadable' ? 'download' : a === 'downloading' ? 'downloading' : 'none';
    } catch { return 'none'; } finally { probeMark(null); }
  })().then(s => { statuses.set(lang, s); return s; });
  pending.set(lang, ask);
  return ask;
}

/** The last known status, without waiting (null until the first check finishes). */
export const listeningStatus = (lang = 'en-US') => (CAN_ASK ? statuses.get(lang) ?? null : 'none');

/** Ask the browser to download its speech pack. Resolves true when private listening is ready. */
export async function installListening(lang = 'en-US') {
  if (!CAN_ASK || typeof SR.install !== 'function') return false;
  statuses.set(lang, 'downloading');
  let ok = false;
  try { ok = !!(await SR.install({ langs: [lang], processLocally: true })); } catch { ok = false; }
  pending.delete(lang);
  return (await checkListening(lang)) === 'on' || ok;
}

/**
 * How this device will listen, given the parent's choices:
 *   'local'  the browser's own on-device recogniser (Chrome on computers)
 *   'phone'  Hearth's speech pack, running on the phone (after a one-time download)
 *   'cloud'  the browser's online service, only after a yes
 *   null     nothing listens: tap mode
 */
export function listeningWay(settings, lang = 'en-US') {
  if (SR && listeningStatus(lang) === 'on') return 'local';
  if (localSpeechState() === 'ready') return 'phone';
  if (SR && settings?.voiceService) return 'cloud';
  return null;
}

/**
 * Private listening, whichever way this device can do it.
 * status: 'on' | 'downloading' | 'download' | 'none' | null (still checking);
 * kind: 'browser' (the browser's own) | 'phone' (Hearth's speech pack).
 * Where both are possible, the browser's own is preferred: it's smaller and nothing comes from us.
 */
export function privateListening(lang = 'en-US') {
  const b = SR ? listeningStatus(lang) : 'none';
  const p = localSpeechState();
  if (b === 'on') return { status: 'on', kind: 'browser' };
  if (p === 'ready') return { status: 'on', kind: 'phone' };
  if (b === 'downloading') return { status: 'downloading', kind: 'browser' };
  if (p === 'downloading') return { status: 'downloading', kind: 'phone' };
  if (b === 'download') return { status: 'download', kind: 'browser' };
  if (b === null) return { status: null, kind: null };
  if (p === 'download') return { status: 'download', kind: 'phone' };
  return { status: 'none', kind: null };
}

/** Start the one-time download for this kind of private listening. Resolves true when ready. */
export const installPrivate = (kind, lang = 'en-US') => (kind === 'phone' ? installLocalSpeech() : installListening(lang));

/** Can this device listen in any way at all (privately, or through the browser's service)? */
export const canListen = () => !!SR || localSpeechSupported();

/** A recogniser for the given way of listening; same interface either way. */
export function createListener({ way, ...opts }) {
  if (way === 'phone') return createLocalRecognizer(opts);
  return createRecognizer({ ...opts, local: way === 'local' });
}

/**
 * Continuous recogniser that survives the browser's habit of stopping after
 * silence. onText(finalSoFar, interim) receives the whole session so far.
 * local: understand speech on the phone only. phrases: words to listen out for
 * (the story's words), which on-device recognition can be nudged towards.
 */
export function createRecognizer({ onText, onState, onError, lang = 'en-US', local = false, phrases = [] } = {}) {
  if (!SR) return null;
  let rec = null, wanted = false, carried = '', sessionFinal = '', usePhrases = local && phrases.length > 0;
  const nudge = () => {
    if (!usePhrases || !('phrases' in rec) || typeof window.SpeechRecognitionPhrase !== 'function') return;
    try { rec.phrases = phrases.map(p => new window.SpeechRecognitionPhrase(p.text, p.boost ?? 1)); } catch { usePhrases = false; }
  };
  const begin = () => {
    rec = new SR();
    rec.lang = lang; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
    if (local) {
      // Never fall back to the online service quietly: if the phone can't do it, stop and say so.
      if (!('processLocally' in SR.prototype)) { wanted = false; onError?.('local-unavailable'); return; }
      try { rec.processLocally = true; } catch { wanted = false; onError?.('local-unavailable'); return; }
      nudge();
    }
    sessionFinal = '';
    rec.onresult = e => {
      let fin = '', interim = '';
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) fin += ' ' + r[0].transcript; else interim += ' ' + r[0].transcript;
      }
      sessionFinal = fin;
      onText?.(`${carried} ${fin}`.trim(), interim.trim());
    };
    rec.onstart = () => onState?.('listening');
    rec.onerror = e => {
      if (e.error === 'phrases-not-supported') { usePhrases = false; return; }   // try again without the word list
      if (local && e.error === 'language-not-supported') {
        // the speech pack isn't on this phone (any more): never switch to the online service by itself
        statuses.set(lang, 'download'); pending.delete(lang);
        wanted = false; onError?.('local-unavailable'); return;
      }
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { wanted = false; onError?.(e.error); }
    };
    rec.onend = () => {
      carried = `${carried} ${sessionFinal}`.trim();
      if (wanted) { try { begin(); } catch { onState?.('stopped'); } } else onState?.('stopped');
    };
    try { rec.start(); } catch (err) { onError?.(String(err)); }
  };
  return {
    start() { if (wanted) return; wanted = true; carried = ''; begin(); },
    stop() { wanted = false; try { rec && rec.stop(); } catch { /* ignore */ } },
    reset() { carried = ''; sessionFinal = ''; },
    get active() { return wanted; },
  };
}

/** Ask for the microphone up front so the permission prompt happens in onboarding, not mid-story. */
export async function requestMic() {
  try {
    if (!navigator.mediaDevices?.getUserMedia) return !!SR;
    (await openMic()).close();   // borrow and give back the shared microphone: just the permission question
    return true;
  } catch { return false; }
}

// ---- simulated reader (demo mode) ----------------------------------------
/** Same interface as createRecognizer, but "reads" the given words aloud-in-spirit. */
export function createSimulatedReader({ words, onText, onState, seed = 11, struggle = 0.6, speakAlong = false }) {
  let timers = [], running = false;
  return {
    start() {
      if (running) return;
      running = true; onState?.('listening');
      const tl = simulatePage(words, { seed, struggle });
      let lastFinal = '';
      tl.forEach(snap => timers.push(setTimeout(() => {
        onText?.(snap.final, snap.interim);
        if (speakAlong && snap.interim && snap.final !== lastFinal) speak(snap.interim, { lang: 'en', rate: 1.05 });
        lastFinal = snap.final;
      }, snap.at)));
      timers.push(setTimeout(() => { running = false; onState?.('stopped'); }, tl[tl.length - 1].at + 400));
    },
    stop() { timers.forEach(clearTimeout); timers = []; running = false; onState?.('stopped'); },
    reset() {},
    get active() { return running; },
  };
}
