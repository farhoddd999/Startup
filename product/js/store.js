// Local-first state. Everything lives on the parent's phone. Nothing about
// their reading leaves the device unless they opt in to share a summary with
// their program (and even then: nights read and sounds learned, never audio).

import { createLearner } from '../engine/learner.js';
import { deviceKey, canSeal, looksSealed, sealText, openText, sealBlob, openBlob, isSealedBlob, storedSize } from './vault.js';

const KEY = 'hearth.v1';
// Where a saved copy goes if it can't be unlocked (say the key was cleared but the
// data wasn't). It is set aside, never deleted, so nothing is lost for good.
const UNREADABLE = 'hearth.v1.unreadable'; // + '.<time>'

export function defaultState() {
  return {
    v: 1,
    onboarded: false,
    family: {
      childName: '', childAge: '4-5', grownup: 'Mama', interests: [], lang: 'en',
      look: { childSkin: 2, childHair: 'puffs', childHairColor: 0, grownupSkin: 2, grownupHair: 'bun', grownupHairColor: 0 },
    },
    learner: createLearner(0),
    settings: { mic: 'voice', voiceService: false, whisperHints: false, narrate: true, program: '', share: false, testerCode: '' },
    stories: {},           // id → {practiced, readTogether, lastAt, recorded}
    generated: [],         // stories written by the story engine
    history: [],           // [{at, id, mode, words, q:{fluent,effortful,helped,skipped}, readable}]
    stats: { nights: 0, wordsAloud: 0, practiceMs: 0 },
    checkins: [],          // tester check-ins answered: [{at, nights}]
    checkinSnooze: 0,      // "not now": ask again from this many nights
    tonight: null,
  };
}

let state = load();
const listeners = new Set();
let key = null;      // this phone's key, once ready; null means data is kept unlocked (as before)
let loaded = false;  // nothing is written until the saved copy has been read
let waiting = null;  // the newest copy still to be written
let writing = null;  // the write in progress, if any
let startedFresh = false; // saved data couldn't be opened this time, so Hearth began again
let migrating = null; // old recordings being locked; new recordings wait for it, so it can't overwrite them

// Plain data from before the lock can be read straight away. Locked data waits for ready.
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw && !looksSealed(raw)) return merge(defaultState(), JSON.parse(raw));
  } catch { /* private mode or blocked storage: run in memory */ }
  return defaultState();
}

/**
 * Resolves once the family's saved data is unlocked and in place. The app waits
 * for this before showing anything. Data saved before the lock existed is locked
 * now, the first time this runs.
 */
export const ready = (async () => {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch { /* storage blocked */ }
  key = await deviceKey();
  if (raw && looksSealed(raw)) {
    // Locked data but no key right now (storage slow or blocked): stop here, write
    // nothing, and let the app offer "try again". The data stays as it is.
    if (!key) throw new Error('saved data is locked and the key could not be reached');
    try {
      state = merge(defaultState(), JSON.parse(await openText(key, raw, KEY)));
    } catch {
      // The key can't open it (say the key was cleared but the data wasn't).
      // Set it aside under its own name, so an earlier set-aside copy is never overwritten.
      // If even that fails (storage full), stop: starting fresh would overwrite the only copy.
      try { localStorage.setItem(`${UNREADABLE}.${Date.now()}`, raw); } catch { throw new Error('could not set aside saved data that cannot be unlocked'); }
      state = defaultState();
      startedFresh = true;
    }
  }
  loaded = true;
  if (key) lockEverything(raw);
  // The key was slow to come (or storage hiccuped): keep the app usable, and lock
  // everything as soon as the key turns up.
  else if (canSeal()) setTimeout(() => deviceKey().then(k => { if (k && !key) { key = k; lockEverything(null); } }), 3000);
  return state;
})();

// Lock what was saved before the lock (or before the key turned up), recordings included.
function lockEverything(raw) {
  if (raw === null || !looksSealed(raw)) persist();
  migrating = sealOldRecordings();
}

/** Did Hearth have to start fresh because saved data couldn't be opened? (Welcome says so, gently.) */
export const wasStartedFresh = () => startedFresh;

/** Is the family's data locked on this phone? */
export const isLocked = () => !!key;

// Writes are queued so the newest state always lands last. Only the latest
// waiting copy is written: older ones are skipped, not stacked up.
function persist() {
  if (!loaded) return;
  const text = JSON.stringify(state);
  if (!key) { try { localStorage.setItem(KEY, text); } catch { /* ignore */ } return; }
  waiting = text;
  writing ||= (async () => {
    while (waiting !== null) {
      const next = waiting; waiting = null;
      try { localStorage.setItem(KEY, await sealText(key, next, KEY)); } catch { /* storage full or blocked */ }
    }
    writing = null;
  })();
}
/** Resolves when everything changed so far has been written. */
export const saved = () => writing || Promise.resolve();

// Saved data from an older version keeps working: new settings get their defaults,
// and anything of the wrong shape is ignored rather than breaking the app.
function merge(base, saved) {
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return base;
  const out = { ...base };
  for (const [k, v] of Object.entries(saved)) {
    const b = base[k];
    if (b && typeof b === 'object' && !Array.isArray(b) && v && typeof v === 'object' && !Array.isArray(v) && k !== 'learner' && k !== 'stories') out[k] = { ...b, ...v };
    else if (b === undefined || b === null || typeof b === typeof v) out[k] = v;
  }
  if (!Array.isArray(out.history)) out.history = [];
  if (!Array.isArray(out.generated)) out.generated = [];
  if (!Array.isArray(out.family.interests)) out.family.interests = [];
  if (!Array.isArray(out.checkins)) out.checkins = [];
  // Families who chose "use my voice" before private listening existed were told the
  // browser's speech service does the listening, and said yes. Keep that choice.
  if (saved.onboarded && saved.settings?.mic === 'voice' && saved.settings.voiceService === undefined) out.settings.voiceService = true;
  return out;
}

export const getState = () => state;
export function save() {
  persist();
  listeners.forEach(fn => fn(state));
}
export function update(fn) { fn(state); save(); }
export function replaceState(next) { state = next; save(); }
/** Replace everything with a restored backup (cleaned by the same rules as saved data). */
export function restoreFrom(saved) { state = merge(defaultState(), saved); save(); }
export function reset() { state = defaultState(); save(); clearRecordings(); }
export const subscribe = fn => (listeners.add(fn), () => listeners.delete(fn));

export function storyRecord(id) {
  return (state.stories[id] ||= { practiced: 0, readTogether: 0, lastAt: 0, recorded: false });
}

// ---- recordings (IndexedDB): the parent's own voice, for night-shift bedtimes ----
const DB = 'hearth-recordings';
function db() {
  return new Promise((res, rej) => {
    if (!('indexedDB' in window)) return rej(new Error('no idb'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('pages');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
export async function saveRecording(storyId, page, blob) {
  try {
    if (migrating) await migrating;
    const d = await db();
    const id = `${storyId}:${page}`;
    const value = key ? await sealBlob(key, blob, `rec:${id}`) : blob;
    await new Promise((res, rej) => { const tx = d.transaction('pages', 'readwrite'); tx.objectStore('pages').put(value, id); tx.oncomplete = res; tx.onerror = rej; });
    update(s => { storyRecord(storyId).recorded = true; });
  } catch { /* storage unavailable: recording simply isn't kept */ }
}
export async function getRecording(storyId, page) {
  try {
    const d = await db();
    const id = `${storyId}:${page}`;
    const value = await new Promise(res => { const r = d.transaction('pages').objectStore('pages').get(id); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); });
    if (isSealedBlob(value) && !key) return null;
    return await openBlob(key, value, `rec:${id}`);
  } catch { return null; }
}

// Recordings kept before the lock existed get locked too, one at a time.
async function sealOldRecordings() {
  try {
    const d = await db();
    const ids = await new Promise(res => {
      const out = [];
      const req = d.transaction('pages').objectStore('pages').openCursor();
      req.onsuccess = () => { const c = req.result; if (!c) return res(out); if (c.value instanceof Blob) out.push(c.key); c.continue(); };
      req.onerror = () => res(out);
    });
    for (const id of ids) {
      const blob = await new Promise(res => { const r = d.transaction('pages').objectStore('pages').get(id); r.onsuccess = () => res(r.result); r.onerror = () => res(null); });
      if (!(blob instanceof Blob)) continue;
      const value = await sealBlob(key, blob, `rec:${id}`);
      // Only replace it if it is still the old, unlocked recording: if the parent deleted
      // or re-recorded this page in the meantime, leave their choice alone.
      await new Promise(res => {
        const tx = d.transaction('pages', 'readwrite');
        const store = tx.objectStore('pages');
        const r = store.get(id);
        r.onsuccess = () => { if (r.result instanceof Blob) store.put(value, id); };
        tx.oncomplete = tx.onerror = tx.onabort = res;
      });
    }
  } catch { /* storage unavailable: try again next time */ }
}
async function clearRecordings() {
  try { const d = await db(); d.transaction('pages', 'readwrite').objectStore('pages').clear(); } catch { /* ignore */ }
}

/** Every page recording of one story, in page order (pages with no recording are left out). */
export async function getStoryRecordings(storyId, pageCount) {
  const out = [];
  for (let p = 0; p < pageCount; p++) {
    const blob = await getRecording(storyId, p);
    if (blob) out.push({ page: p, blob });
  }
  return out;
}

/** Delete one story's recordings from this phone. */
export async function deleteStoryRecordings(storyId) {
  try {
    const d = await db();
    await new Promise((res, rej) => {
      const tx = d.transaction('pages', 'readwrite');
      const range = IDBKeyRange.bound(`${storyId}:`, `${storyId}:￿`);
      tx.objectStore('pages').delete(range);
      tx.oncomplete = res; tx.onerror = rej;
    });
  } catch { /* storage unavailable: nothing was kept */ }
  update(s => { if (s.stories[storyId]) s.stories[storyId].recorded = false; });
}

/** Delete every recording on this phone, and nothing else. */
export async function deleteAllRecordings() {
  await clearRecordings();
  update(s => { Object.values(s.stories).forEach(r => { r.recorded = false; }); });
}

/** What's kept: how many stories have recordings, and how much room they take. */
export async function recordingsSummary() {
  try {
    const d = await db();
    return await new Promise(res => {
      const stories = new Set();
      let bytes = 0;
      const req = d.transaction('pages').objectStore('pages').openCursor();
      req.onsuccess = () => {
        const c = req.result;
        if (!c) return res({ stories: stories.size, bytes });
        stories.add(String(c.key).split(':')[0]);
        bytes += storedSize(c.value);
        c.continue();
      };
      req.onerror = () => res({ stories: 0, bytes: 0 });
    });
  } catch { return { stories: 0, bytes: 0 }; }
}
