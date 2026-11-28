// Send your voice: the sound file is built correctly and carries no names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeWav, normalize, audioFileName, sizeLabel, RATE } from '../js/voicefile.js';

test('encodeWav writes a valid 16-bit mono WAV header', async () => {
  const samples = new Float32Array(RATE); // one second
  for (let i = 0; i < samples.length; i++) samples[i] = Math.sin(i / 10) * 0.5;
  const blob = encodeWav(samples, RATE);
  const v = new DataView(await blob.arrayBuffer());
  const str = (o, n) => String.fromCharCode(...new Uint8Array(v.buffer, o, n));
  assert.equal(str(0, 4), 'RIFF');
  assert.equal(str(8, 4), 'WAVE');
  assert.equal(v.getUint16(20, true), 1, 'PCM');
  assert.equal(v.getUint16(22, true), 1, 'mono');
  assert.equal(v.getUint32(24, true), RATE);
  assert.equal(v.getUint16(34, true), 16);
  assert.equal(v.getUint32(40, true), RATE * 2);
  assert.equal(blob.size, 44 + RATE * 2);
  assert.equal(blob.type, 'audio/wav');
});

test('encodeWav clips instead of wrapping around', async () => {
  const v = new DataView(await encodeWav(new Float32Array([2, -2]), RATE).arrayBuffer());
  assert.equal(v.getInt16(44, true), 0x7fff);
  assert.equal(v.getInt16(46, true), -0x8000);
});

test('normalize brings speech up to about -1 dB, capped at 4x', () => {
  const a = normalize(new Float32Array([0.3, -0.2]));
  assert.ok(Math.abs(Math.max(...a.map(Math.abs)) - 0.89) < 0.01);
  const quiet = normalize(new Float32Array([0.05, -0.01]));
  assert.ok(Math.abs(quiet[0] - 0.2) < 1e-6, 'never more than 4 times louder');
  const loud = normalize(new Float32Array([1, -1]));
  assert.ok(loud[0] <= 0.9, 'too-loud recordings come down');
  const silence = normalize(new Float32Array([0, 0]));
  assert.deepEqual([...silence], [0, 0]);
});

test('file names have no names in them, only the story and the date', () => {
  const d = new Date('2026-11-28T20:00:00Z');
  assert.equal(audioFileName('tap-tap-tap', d), 'hearth-bedtime-story-tap-tap-tap-2026-11-28.wav');
  assert.equal(audioFileName('../../Amara <b>', d), 'hearth-bedtime-story-amara-b-2026-11-28.wav');
  assert.match(audioFileName('', d), /^hearth-bedtime-story-story-2026-11-28\.wav$/);
});

test('sizes round up, so the real file is never bigger than promised', () => {
  assert.equal(sizeLabel(880000), '900 KB');
  assert.equal(sizeLabel(1010000), '1.1 MB');
  assert.equal(sizeLabel(5000), '100 KB');
});
