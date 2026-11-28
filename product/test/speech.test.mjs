// Private listening on phones: the words the recogniser listens for, and the speech pack's integrity.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { grammarFor, localSpeechSupported, localSpeechState } from '../js/speech-local.js';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

test('the recogniser listens for the page’s words, plus “something else”', () => {
  const g = grammarFor([{ text: 'Sam' }, { text: 'can’t' }, { text: 'pat' }, 'A cat! A cat.', { text: '' }]);
  assert.deepEqual(g, ['sam', "can't", 'pat', 'a', 'cat', '[unk]']);
});

test('without a browser there is nothing to run, and nothing claims to be ready', () => {
  assert.equal(localSpeechSupported(), false);
  assert.equal(localSpeechState(), 'none');
});

test('the speech pack on disk matches its manifest, part by part', () => {
  const dir = path.join(APP, 'models', 'en-us-0.15');
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  assert.equal(m.license, 'Apache-2.0');
  const all = createHash('sha256');
  let size = 0;
  for (const p of m.parts) {
    assert.match(p.file, /^[\w.-]+$/);
    const buf = fs.readFileSync(path.join(dir, p.file));
    assert.equal(buf.length, p.size);
    assert.ok(p.size <= 20 * 1024 * 1024, 'every part stays under the hosts’ file size limits');
    assert.equal(createHash('sha256').update(buf).digest('hex'), p.sha256);
    all.update(buf); size += buf.length;
  }
  assert.equal(size, m.size);
  assert.equal(all.digest('hex'), m.sha256);
});

test('the engine ships with its licence and notice', () => {
  for (const d of ['vendor/vosk-0.0.8-h2', 'models/en-us-0.15']) {
    assert.match(fs.readFileSync(path.join(APP, d, 'LICENSE.txt'), 'utf8'), /Apache License\s+Version 2\.0/);
    assert.ok(fs.readFileSync(path.join(APP, d, 'NOTICE.txt'), 'utf8').length > 100);
  }
  const worker = fs.readFileSync(path.join(APP, 'vendor/vosk-0.0.8-h2/vosk-worker.js'), 'latin1');
  assert.ok(worker.includes('wasmBinaryFile="vosk.wasm"'), 'the engine is loaded from its own file, not a data string');
  assert.ok(worker.includes('failed its check'), 'the model download checks every part');
  assert.ok(!/https?:\/\/(?!github\.com\/ccoreilly)[a-z0-9.-]+\.[a-z]{2,}\//i.test(worker.slice(0, 400)), 'no third-party address in the header');
});
