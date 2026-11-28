// Local-first state. Everything lives on the parent's phone. Nothing about
// their reading leaves the device unless they opt in to share a summary with
// their program (and even then: nights read and sounds learned, never audio).

import { createLearner } from '../engine/learner.js';

const KEY = 'hearth.v1';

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

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return merge(defaultState(), JSON.parse(raw));
  } catch { /* private mode or blocked storage: run in memory */ }
  return defaultState();
}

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
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ }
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
    const d = await db();
    await new Promise((res, rej) => { const tx = d.transaction('pages', 'readwrite'); tx.objectStore('pages').put(blob, `${storyId}:${page}`); tx.oncomplete = res; tx.onerror = rej; });
    update(s => { storyRecord(storyId).recorded = true; });
  } catch { /* storage unavailable: recording simply isn't kept */ }
}
export async function getRecording(storyId, page) {
  try {
    const d = await db();
    return await new Promise(res => { const r = d.transaction('pages').objectStore('pages').get(`${storyId}:${page}`); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); });
  } catch { return null; }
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
        bytes += c.value?.size || 0;
        c.continue();
      };
      req.onerror = () => res({ stories: 0, bytes: 0 });
    });
  } catch { return { stories: 0, bytes: 0 }; }
}
