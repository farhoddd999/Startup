// Private listening on phones: a small speech recogniser (Vosk, Apache-2.0) that runs
// inside a worker on the phone. After a one-time download of its speech pack, the
// sound of the parent's voice is turned into words on the phone and goes nowhere.
//
// It listens only for the words on the page (plus "something else"), which keeps a
// small model fast and accurate. The engine and the speech pack come from our own
// site: the worker checks every part of the pack against its SHA-256 before use, and
// the worker's own security policy lets it reach nothing but this site.

import { openMic } from './mic.js';

const BASE = new URL('../', import.meta.url);
const ENGINE_URL = new URL('vendor/vosk-0.0.8-h2/vosk-worker.js', BASE).href;
const MODEL_URL = new URL('models/en-us-0.15/manifest.json', BASE).href;
const MODEL_ID = 'en-us-0.15';
const FLAG = 'hearth.speech';          // localStorage: which speech pack is ready on this phone
const STORE = '/vosk';
const STALL_MS = 120000;                 // the worker keeps the unpacked pack in this IndexedDB database

let engine = null;                     // { worker, ready: Promise<boolean> } for this visit
let installing = null;                 // Promise<boolean> while a download runs
const progressListeners = new Set();
let lastProgress = null;

const hasWindow = typeof window !== 'undefined';

// iPhones can start sound processing paused when it isn't begun straight from a tap.
// Any tap or key press brings paused listening back.
const contexts = new Set();
if (hasWindow) {
  const wake = () => contexts.forEach(c => { if (c.state === 'suspended') c.resume().catch(() => {}); });
  document.addEventListener('pointerdown', wake, { capture: true, passive: true });
  document.addEventListener('keydown', wake, { capture: true });
}
/** Can this browser run the recogniser at all? */
export function localSpeechSupported() {
  if (!hasWindow) return false;
  return !!(window.Worker && window.WebAssembly && (window.AudioContext || window.webkitAudioContext)
    && window.indexedDB && window.crypto?.subtle && navigator.mediaDevices?.getUserMedia);
}

const readFlag = () => { try { return JSON.parse(localStorage.getItem(FLAG) || 'null'); } catch { return null; } };
const writeFlag = v => { try { if (v) localStorage.setItem(FLAG, JSON.stringify(v)); else localStorage.removeItem(FLAG); } catch { /* ignore */ } };

/** 'ready' | 'downloading' | 'download' (possible, not yet) | 'none' (not possible here). */
export function localSpeechState() {
  if (!localSpeechSupported()) return 'none';
  if (installing) return 'downloading';
  return readFlag()?.model === MODEL_ID ? 'ready' : 'download';
}

/** In the iPhone app the speech pack ships inside the app: setting it up downloads nothing. */
export const packBundled = () => !!(hasWindow && window.Capacitor?.isNativePlatform?.());

/** Is this phone on mobile data (or asking to save data)? Not every browser can tell. */
export function onMobileData() {
  const c = hasWindow ? navigator.connection : null;
  return !packBundled() && !!(c && (c.saveData || c.type === 'cellular'));
}

/** The speech pack's download size, from its manifest (a tiny file on our own site). */
let manifest = null;
export async function speechPackSize() {
  try {
    manifest ||= await (await fetch(MODEL_URL, { cache: 'no-cache' })).json();
    return manifest.size || 0;
  } catch { return 0; }
}

/** Follow download progress: fn({ loaded, total }). Returns an unsubscribe function. */
export function onSpeechProgress(fn) { progressListeners.add(fn); if (lastProgress) fn(lastProgress); return () => progressListeners.delete(fn); }

function startEngine() {
  if (engine) return engine;
  const worker = new Worker(ENGINE_URL);
  const listeners = new Set();
  worker.addEventListener('message', e => listeners.forEach(fn => fn(e.data || {})));
  let lastSign = Date.now(), watchdog = null;
  const ready = new Promise(resolve => {
    const finish = ok => { clearInterval(watchdog); resolve(ok); };
    const off = msg => {
      lastSign = Date.now();
      if (msg.event === 'progress') { lastProgress = { loaded: msg.loaded, total: msg.total, unpacking: !!msg.unpacking }; progressListeners.forEach(fn => fn(lastProgress)); }
      if (msg.event === 'load') { listeners.delete(off); finish(!!msg.result); }
      if (msg.event === 'error' && !msg.recognizerId) { listeners.delete(off); finish(false); }
    };
    listeners.add(off);
    // A failure inside the worker (a refused part, say) is handled here: Hearth goes back to tapping.
    worker.addEventListener('error', e => { e.preventDefault(); finish(false); });
    // A download that stops moving (a dropped connection that never errors) gives up after
    // two minutes of silence, so the parent isn't left watching "Downloading" forever.
    watchdog = setInterval(() => { if (Date.now() - lastSign > STALL_MS) finish(false); }, 5000);
  });
  worker.postMessage({ action: 'set', key: 'logLevel', value: -1 });
  worker.postMessage({ action: 'load', modelUrl: MODEL_URL });
  engine = { worker, ready, listeners };
  ready.then(ok => { if (!ok) stopEngine(); });
  return engine;
}

function stopEngine() {
  if (!engine) return;
  try { engine.worker.postMessage({ action: 'terminate' }); engine.worker.terminate(); } catch { /* ignore */ }
  engine = null;
}

/**
 * Is the unpacked speech pack still on this phone? Browsers can clear site storage when
 * a phone is short of space. If it's gone, Hearth says so and offers the download again,
 * rather than letting the engine download 28 MB again without asking.
 */
async function packPresent() {
  try {
    if (!indexedDB.databases) return true;
    return (await indexedDB.databases()).some(d => d.name === STORE);
  } catch { return true; }
}

/** Start the recogniser early (at home), so it's ready by the time a story opens. */
export async function warmUpLocalSpeech() {
  if (localSpeechState() !== 'ready' || engine) return;
  if (!(await packPresent())) { writeFlag(null); return; }
  startEngine();
}

/** Download and unpack the speech pack once. Resolves true when private listening is ready. */
export function installLocalSpeech() {
  if (!localSpeechSupported()) return Promise.resolve(false);
  if (installing) return installing;
  lastProgress = { loaded: 0, total: 0 };
  installing = startEngine().ready.then(async ok => {
    installing = null;
    if (ok) {
      writeFlag({ model: MODEL_ID, at: Date.now() });
      // Ask the browser to keep the pack, so it isn't cleared when the phone is short of space.
      // (Not in Firefox, which turns this into a permission question that would only confuse.)
      if (!/Firefox\//.test(navigator.userAgent)) { try { await navigator.storage?.persist?.(); } catch { /* ignore */ } }
    }
    return ok;
  });
  return installing;
}

/** Remove the speech pack from this phone. */
export async function removeLocalSpeech() {
  stopEngine();
  writeFlag(null);
  await new Promise(res => { try { const r = indexedDB.deleteDatabase(STORE); r.onsuccess = r.onerror = r.onblocked = () => res(); } catch { res(); } });
}

/** Words the recogniser should listen for: lower case, letters and apostrophes only. */
export function grammarFor(phrases) {
  const words = new Set();
  for (const p of phrases || []) for (const w of String(p.text ?? p).toLowerCase().replace(/[’]/g, "'").split(/[^a-z']+/)) {
    const clean = w.replace(/^'+|'+$/g, '');
    if (clean) words.add(clean);
  }
  return [...words, '[unk]'];
}

const stripUnk = s => String(s || '').replace(/\[unk\]/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Same interface as voice.js createRecognizer: start, stop, reset, active.
 * onText(finalSoFar, interim) receives the whole session so far.
 */
export function createLocalRecognizer({ onText, onState, onError, phrases = [] } = {}) {
  if (localSpeechState() !== 'ready') return null;
  const grammar = JSON.stringify(grammarFor(phrases));
  let wanted = false, carried = '', mic = null, ctx = null, node = null, src = null, sink = null, id = null, listener = null;

  async function start() {
    if (wanted) return;
    wanted = true; carried = '';
    if (!engine && !(await packPresent())) { writeFlag(null); wanted = false; onError?.('local-unavailable'); return; }
    onState?.('starting');
    const eng = startEngine();
    try {
      mic = await openMic();
    } catch (e) { wanted = false; onError?.(e?.name === 'NotAllowedError' ? 'not-allowed' : 'local-failed'); return; }
    if (!(await eng.ready)) { cleanup(); wanted = false; onError?.('local-unavailable'); return; }
    if (!wanted) { cleanup(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    contexts.add(ctx);
    id = crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2);
    listener = msg => {
      if (msg.recognizerId !== id) return;
      if (msg.event === 'partialresult') onText?.(carried, stripUnk(msg.result?.partial));
      else if (msg.event === 'result') {
        const text = stripUnk(msg.result?.text);
        if (text) carried = `${carried} ${text}`.trim();
        onText?.(carried, '');
      } else if (msg.event === 'error') { stop(); onError?.('local-failed'); }
    };
    eng.listeners.add(listener);
    eng.worker.postMessage({ action: 'create', recognizerId: id, sampleRate: ctx.sampleRate, grammar });
    src = ctx.createMediaStreamSource(mic.stream);
    // ScriptProcessor works on every phone browser; the sound goes to the worker only.
    node = ctx.createScriptProcessor(4096, 1, 1);
    node.onaudioprocess = e => {
      if (!wanted || !engine) return;
      const input = e.inputBuffer.getChannelData(0);
      const data = new Float32Array(input.length);
      for (let i = 0; i < input.length; i++) data[i] = input[i] * 0x8000;
      engine.worker.postMessage({ action: 'audioChunk', data, recognizerId: id, sampleRate: ctx.sampleRate }, [data.buffer]);
    };
    sink = ctx.createGain(); sink.gain.value = 0;   // keeps the processor running without playing anything back
    src.connect(node); node.connect(sink); sink.connect(ctx.destination);
    if (ctx.state === 'suspended') { try { await ctx.resume(); } catch { /* ignore */ } }
    onState?.('listening');
  }

  function cleanup() {
    try { node && (node.onaudioprocess = null); src?.disconnect(); node?.disconnect(); sink?.disconnect(); } catch { /* ignore */ }
    mic?.close();
    if (ctx) { contexts.delete(ctx); try { ctx.close(); } catch { /* ignore */ } }
    if (engine && id) { engine.worker.postMessage({ action: 'remove', recognizerId: id }); if (listener) engine.listeners.delete(listener); }
    mic = ctx = node = src = sink = null; id = null; listener = null;
  }

  function stop() {
    if (!wanted) return;
    wanted = false;
    cleanup();
    onState?.('stopped');
  }

  return { start, stop, reset() { carried = ''; }, get active() { return wanted; } };
}

/**
 * Recognise a recording already in memory (used by tests, and to check the pack works).
 * samples: Float32Array in -1..1. Resolves with the words heard.
 */
export function transcribe(samples, sampleRate, phrases) {
  const eng = startEngine();
  return eng.ready.then(ok => new Promise((resolve, reject) => {
    if (!ok) return reject(new Error('speech pack not ready'));
    const id = `t${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
    let text = '';
    const fn = msg => {
      if (msg.recognizerId !== id) return;
      if (msg.event === 'result') text = `${text} ${stripUnk(msg.result?.text)}`.trim();
      if (msg.event === 'result' && done) { eng.listeners.delete(fn); eng.worker.postMessage({ action: 'remove', recognizerId: id }); resolve(text); }
      if (msg.event === 'error') { eng.listeners.delete(fn); reject(new Error(msg.error)); }
    };
    let done = false;
    eng.listeners.add(fn);
    eng.worker.postMessage({ action: 'create', recognizerId: id, sampleRate, grammar: JSON.stringify(grammarFor(phrases)) });
    for (let off = 0; off < samples.length; off += 4096) {
      const chunk = samples.subarray(off, off + 4096);
      const data = new Float32Array(chunk.length);
      for (let i = 0; i < chunk.length; i++) data[i] = chunk[i] * 0x8000;
      eng.worker.postMessage({ action: 'audioChunk', data, recognizerId: id, sampleRate }, [data.buffer]);
    }
    done = true;
    eng.worker.postMessage({ action: 'retrieveFinalResult', recognizerId: id });
  }));
}
