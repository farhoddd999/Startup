// The lock on saved data: what is sealed can be opened only with the same key and label,
// and nothing readable is left in what gets written.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canSeal, looksSealed, createKey, sealText, openText, isSealedText, sealBlob, openBlob, isSealedBlob, storedSize } from '../js/vault.js';

const family = JSON.stringify({ family: { childName: 'Mateo', grownup: 'Mama' }, stats: { nights: 12 } });

test('this runtime can seal', () => assert.ok(canSeal()));

test('sealed text opens again with the same key and label', async () => {
  const key = await createKey();
  const sealed = await sealText(key, family, 'hearth.v1');
  assert.ok(isSealedText(sealed));
  assert.equal(await openText(key, sealed, 'hearth.v1'), family);
});

test('sealed text keeps nothing from the saved data readable', async () => {
  const sealed = await sealText(await createKey(), family, 'hearth.v1');
  assert.ok(!sealed.includes('Mateo'));
  assert.ok(!sealed.includes('Mama'));
  assert.ok(!sealed.includes('nights'));
  // The only readable parts are the envelope's own fields.
  const v = JSON.parse(sealed);
  assert.deepEqual(Object.keys(v).sort(), ['data', 'iv', 'sealed']);
  const inside = Buffer.from(v.data, 'base64').toString('latin1');
  for (const plain of ['Mateo', 'Mama', 'childName', 'nights', '"nights":12']) assert.ok(!inside.includes(plain), plain);
});

test('the same text seals differently each time (fresh IV)', async () => {
  const key = await createKey();
  assert.notEqual(await sealText(key, family, 'x'), await sealText(key, family, 'x'));
});

test('a different key, a different label, or a changed byte cannot open it', async () => {
  const key = await createKey();
  const sealed = await sealText(key, family, 'hearth.v1');
  await assert.rejects(openText(await createKey(), sealed, 'hearth.v1'));
  await assert.rejects(openText(key, sealed, 'somewhere-else'));
  const v = JSON.parse(sealed);
  const bytes = Buffer.from(v.data, 'base64'); bytes[0] ^= 1;
  await assert.rejects(openText(key, JSON.stringify({ ...v, data: bytes.toString('base64') }), 'hearth.v1'));
});

test('the key itself cannot be read out', async () => {
  const key = await createKey();
  assert.equal(key.extractable, false);
  await assert.rejects(crypto.subtle.exportKey('raw', key));
});

test('plain saved data from before the lock is told apart from sealed data', () => {
  assert.equal(isSealedText(family), false);
  assert.equal(isSealedText('{"sealed":1,"iv":"a"}'), false);
  assert.equal(isSealedText('{"sealed":'), false);
  assert.equal(isSealedText(null), false);
  // A damaged envelope is still never mistaken for plain data (so it is set aside, not overwritten).
  assert.equal(looksSealed('{"sealed":1,"iv":2,"data":3}'), true);
  assert.equal(looksSealed(family), false);
});

test('large state (a long reading history) seals and opens', async () => {
  const key = await createKey();
  const big = JSON.stringify({ history: Array.from({ length: 5000 }, (_, i) => ({ at: i, id: `story-${i}`, words: 40 })) });
  assert.ok(big.length > 200_000);
  assert.equal(await openText(key, await sealText(key, big, 'k'), 'k'), big);
});

test('recordings seal and open as the same sound, with their type', async () => {
  const key = await createKey();
  const audio = new Blob([new Uint8Array([1, 2, 3, 4, 5, 250])], { type: 'audio/webm' });
  const sealed = await sealBlob(key, audio, 'rec:fox:0');
  assert.ok(isSealedBlob(sealed));
  assert.equal(sealed.type, undefined, 'the format is sealed too');
  assert.equal(storedSize(sealed), 1 + 'audio/webm'.length + 6 + 16); // format, sound, 16-byte check tag
  const back = await openBlob(key, sealed, 'rec:fox:0');
  assert.equal(back.type, 'audio/webm');
  assert.deepEqual(new Uint8Array(await back.arrayBuffer()), new Uint8Array([1, 2, 3, 4, 5, 250]));
});

test('a recording cannot be opened under another page\'s label', async () => {
  const key = await createKey();
  const sealed = await sealBlob(key, new Blob([new Uint8Array([9, 9])]), 'rec:fox:0');
  await assert.rejects(openBlob(key, sealed, 'rec:fox:1'));
});

test('recordings kept before the lock still play', async () => {
  const old = new Blob([new Uint8Array([7, 7, 7])], { type: 'audio/mp4' });
  assert.equal(isSealedBlob(old), false);
  assert.equal(await openBlob(await createKey(), old, 'rec:fox:0'), old);
  assert.equal(storedSize(old), 3);
  assert.equal(await openBlob(null, null, 'rec:fox:0'), null);
});
