// "Send your voice": turns a story's page recordings into one sound file, on the
// phone. Nothing is uploaded. The file only leaves the phone if the parent sends it
// (to the other parent, a grandparent, or onto a Yoto card or Creative-Tonie).
//
// The file is a plain WAV: every phone, computer and audio player can open it, and
// it needs no extra code. Mono speech at 16 kHz is clear for a voice and small
// (about 2 MB a minute), which matters on a phone plan with a data limit.

import { getStoryRecordings } from './store.js';

export const RATE = 16000;
const GAP_SEC = 1.0;          // a short pause where the page turns
const TARGET_PEAK = 0.89;     // about -1 dB: quiet phone recordings come out at a comfortable level
const MAX_GAIN = 4;

/**
 * Join one story's recordings into a single WAV blob.
 * Returns { blob, seconds, pages } or null when there are no recordings.
 */
export async function makeStoryAudio(storyId, pageCount) {
  const parts = await getStoryRecordings(storyId, pageCount);
  if (!parts.length) return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!AC || !OAC) throw new Error('no-audio');
  const ctx = new AC();
  const buffers = [];
  try {
    for (const { blob } of parts) {
      try { buffers.push(await ctx.decodeAudioData(await blob.arrayBuffer())); } catch { /* a damaged page is skipped */ }
    }
  } finally { ctx.close?.(); }
  if (!buffers.length) return null;

  // Lay the pages end to end with a pause between them; the offline context also resamples to 16 kHz mono.
  const seconds = buffers.reduce((s, b) => s + b.duration, 0) + GAP_SEC * (buffers.length - 1);
  const offline = new OAC(1, Math.ceil(seconds * RATE) + RATE / 10, RATE);
  let at = 0;
  for (const b of buffers) {
    const src = offline.createBufferSource();
    src.buffer = b;
    src.connect(offline.destination);
    src.start(at);
    at += b.duration + GAP_SEC;
  }
  const rendered = await offline.startRendering();
  const samples = rendered.getChannelData(0);
  normalize(samples);
  return { blob: encodeWav(samples, RATE), seconds, pages: buffers.length };
}

/** Bring a quiet recording up to a comfortable level, never louder than MAX_GAIN times. */
export function normalize(samples) {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) { const a = Math.abs(samples[i]); if (a > peak) peak = a; }
  if (peak < 1e-4) return samples;
  const gain = Math.min(MAX_GAIN, TARGET_PEAK / peak);
  if (Math.abs(gain - 1) < 0.02) return samples;
  for (let i = 0; i < samples.length; i++) samples[i] *= gain;
  return samples;
}

/** 16-bit PCM mono WAV. */
export function encodeWav(samples, rate = RATE) {
  const bytes = samples.length * 2;
  const buf = new ArrayBuffer(44 + bytes);
  const v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + bytes, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, bytes, true);
  let o = 44;
  for (let i = 0; i < samples.length; i++, o += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

/** A file name with no names in it: just the story and the date. */
export function audioFileName(storyId, date = new Date()) {
  const slug = String(storyId).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'story';
  return `hearth-bedtime-story-${slug}-${date.toISOString().slice(0, 10)}.wav`;
}

/** "About 3 MB" style size, rounded up so it never surprises anyone. */
export const sizeLabel = bytes => (bytes < 1e6 ? `${Math.max(1, Math.ceil(bytes / 1e5)) * 100} KB` : `${Math.ceil(bytes / 1e6 * 10) / 10} MB`);
