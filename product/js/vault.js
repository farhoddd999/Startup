// The lock on the family's saved data. Everything Hearth keeps on the phone (the
// family's progress and the parent's recorded voice) is sealed with AES-GCM before
// it is written. The key is made on this phone, is marked non-extractable (no
// script, ours included, can read the key itself out), and is kept by the
// browser in IndexedDB, apart from the data it locks.
//
// Be honest about what this does. The browser keeps that key in the same profile
// as the data, so someone with a full copy of the browser's profile and the
// know-how to dig the key out could open it. What it does stop: anything that
// reads the saved text (a localStorage dump, a support screenshot of storage,
// a tool that only copies one store), and it means nothing about the family
// sits on the phone as plain text. The strong protection is still the phone's
// own lock and its disk encryption; this is a layer on top.

// The functions that take a key work anywhere Web Crypto exists (browsers and
// Node 20+), so they are tested in Node. Only deviceKey() needs a browser.

const ALGO = 'AES-GCM';
const VERSION = 1;

const subtle = () => globalThis.crypto?.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder();

/** True when this browser can lock data at all (Web Crypto exists only on https and in the apps). */
export const canSeal = () => !!subtle() && typeof globalThis.crypto.getRandomValues === 'function';

/** A new 256-bit key that can lock and unlock, but never be read out. */
export function createKey() {
  return subtle().generateKey({ name: ALGO, length: 256 }, false, ['encrypt', 'decrypt']);
}

// The label is sealed in with the data (as "additional data"), so a sealed value
// can't be moved to another place, say one story's recording swapped for another's.
const params = (iv, label) => ({ name: ALGO, iv, additionalData: enc.encode(`hearth:${label}`) });

function toB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** Does this saved text claim to be sealed (even if it is damaged)? Such text is never treated as plain data. */
export const looksSealed = raw => typeof raw === 'string' && raw.startsWith('{"sealed":');

/** Is this saved text a well-formed sealed value (and not plain JSON from before the lock)? */
export function isSealedText(raw) {
  if (typeof raw !== 'string' || !raw.startsWith('{"sealed":')) return false;
  try { const v = JSON.parse(raw); return v.sealed === VERSION && typeof v.iv === 'string' && typeof v.data === 'string'; } catch { return false; }
}

/** Lock a string. Returns a string that is safe to keep in localStorage. */
export async function sealText(key, text, label) {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await subtle().encrypt(params(iv, label), key, enc.encode(text)));
  return JSON.stringify({ sealed: VERSION, iv: toB64(iv), data: toB64(data) });
}

/** Unlock a string sealed by sealText with the same key and label. Throws if it was changed or the key is wrong. */
export async function openText(key, sealed, label) {
  const v = JSON.parse(sealed);
  if (v?.sealed !== VERSION) throw new Error('not sealed');
  const plain = await subtle().decrypt(params(fromB64(v.iv), label), key, fromB64(v.data));
  return dec.decode(plain);
}

/** Is this stored value a sealed recording (and not a plain Blob from before the lock)? */
export const isSealedBlob = v => !!v && typeof v === 'object' && v.sealed === VERSION && v.iv instanceof Uint8Array && v.data instanceof ArrayBuffer;

/** Lock a recording. The result is a plain object IndexedDB can keep. */
// The audio format (like "audio/webm") is sealed in too, ahead of the sound:
// one byte for its length, then the format, then the sound itself.
export async function sealBlob(key, blob, label) {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const type = enc.encode((blob.type || '').slice(0, 255)).subarray(0, 255);
  const audio = new Uint8Array(await blob.arrayBuffer());
  const plain = new Uint8Array(1 + type.length + audio.length);
  plain[0] = type.length; plain.set(type, 1); plain.set(audio, 1 + type.length);
  const data = await subtle().encrypt(params(iv, label), key, plain);
  return { sealed: VERSION, iv, data };
}

/** Unlock a recording. Plain Blobs saved before the lock are returned as they are. */
export async function openBlob(key, value, label) {
  if (!isSealedBlob(value)) return value instanceof Blob ? value : null;
  const plain = new Uint8Array(await subtle().decrypt(params(value.iv, label), key, value.data));
  // Early test builds kept the format outside the seal.
  if (typeof value.type === 'string') return new Blob([plain], { type: value.type });
  const n = plain[0];
  return new Blob([plain.subarray(1 + n)], { type: dec.decode(plain.subarray(1, 1 + n)) });
}

/** Bytes a stored recording takes, sealed or not. */
export const storedSize = v => (isSealedBlob(v) ? v.data.byteLength : v?.size || 0);

// ---- the phone's key, kept in IndexedDB (browser only) ----
const KEY_DB = 'hearth-keys';
const KEY_ID = 'device';
let keyPromise = null;

function openKeyDb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(KEY_DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('keys');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(new Error('blocked'));
  });
}

/**
 * This phone's key: made the first time, then the same one every time after.
 * Resolves to null where locking isn't possible (no Web Crypto, or storage is
 * blocked, as in some private windows); Hearth then keeps data as it did before.
 */
export function deviceKey() {
  return (keyPromise ||= withTimeout(findOrMakeKey(), KEY_WAIT_MS).then(k => {
    if (!k) keyPromise = null; // a failed try isn't remembered: the next call tries again
    return k;
  }));
}

// Some browsers can leave an IndexedDB request hanging. Never wait forever for the key.
const KEY_WAIT_MS = 5000;
function withTimeout(p, ms) {
  let timer;
  return Promise.race([p, new Promise(res => { timer = setTimeout(() => res(null), ms); })]).finally(() => clearTimeout(timer));
}

function findOrMakeKey() {
  return ((async () => {
    if (!canSeal() || !globalThis.indexedDB) return null;
    const d = await openKeyDb();
    try {
    const get = () => new Promise((res, rej) => { const r = d.transaction('keys').objectStore('keys').get(KEY_ID); r.onsuccess = () => res(r.result || null); r.onerror = () => rej(r.error); });
    const found = await get();
    if (found instanceof CryptoKey) return found;
    const key = await createKey();
    // "add", not "put": if another tab made a key a moment ago, keep that one.
    await new Promise(res => { const tx = d.transaction('keys', 'readwrite'); tx.objectStore('keys').add(key, KEY_ID); tx.oncomplete = res; tx.onerror = tx.onabort = e => { e.preventDefault?.(); res(); }; });
    const kept = await get();
    if (!(kept instanceof CryptoKey)) return null; // this browser can't keep keys: don't lock what we couldn't unlock tomorrow
    return kept;
    } finally { d.close(); }
  })().catch(() => null));
}
