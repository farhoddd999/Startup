// Builds Hearth's private listening for phones from two pinned sources:
//
//   1. the speech engine: the npm package vosk-browser@0.0.8 (Apache-2.0),
//      a WebAssembly build of Vosk/Kaldi;
//   2. the speech model: vosk-model-small-en-us-0.15 (Apache-2.0) from
//      https://alphacephei.com/vosk/models, checked against its SHA-256 below.
//
// Output (served from our own site, nothing from anyone else's):
//   product/vendor/vosk-0.0.8-h2/vosk-worker.js   the engine's worker, as a real file
//   product/vendor/vosk-0.0.8-h2/vosk.wasm        the engine itself
//   product/models/<model>/manifest.json       the model's parts and their SHA-256
//   product/models/<model>/part-N.bin          the model, a .tar.gz cut into parts
//
// Changes to the engine's worker, and why:
//   - The WebAssembly is moved out of a base64 string into vosk.wasm (smaller, cacheable).
//   - Downloading the model reads a manifest, fetches each part from our own site
//     only, and checks every part's SHA-256 before the engine may use it.
//     Parts keep each file under hosting limits (25 MiB on Cloudflare).
//   - It reports download progress to the app.
//   - A one-word upstream fix: its async helper stops after reporting a failure.
// The engine's own code is otherwise unchanged.
//
// Usage: node tools/build-speech.mjs <path to vosk-model-small-en-us-0.15.zip> [--keep-lm]
// The output is reproducible: the same inputs give byte-for-byte the same files.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(HERE, '..');
// The folder name changes whenever the built worker changes (it's cached for good on phones).
const ENGINE = { name: 'vosk-browser', version: '0.0.8', folder: 'vosk-0.0.8-h2' };
ENGINE.dir = path.join(APP, 'vendor', ENGINE.folder);
const MODEL = {
  name: 'vosk-model-small-en-us-0.15',
  zipSha256: '30f26242c4eb449f948e42cb302dd7a686cb29a3423a8367f99ff41780942498',
  dir: path.join(APP, 'models', 'en-us-0.15'),
};
const PART_SIZE = 20 * 1024 * 1024;   // 20 MiB: well under every host's per-file limit

const sha256 = buf => createHash('sha256').update(buf).digest('hex');
const die = msg => { console.error(`build-speech: ${msg}`); process.exit(1); };

// ---- 1. the engine's worker and WebAssembly ----------------------------------------
function buildEngine() {
  const pkgDir = path.join(APP, 'node_modules', ENGINE.name);
  const pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));
  if (pkg.version !== ENGINE.version) die(`expected ${ENGINE.name}@${ENGINE.version}, found ${pkg.version}. Run npm ci.`);
  const lib = fs.readFileSync(path.join(pkgDir, 'dist', 'vosk.js'), 'utf8');
  const m = lib.match(/createBase64WorkerFactory\('([A-Za-z0-9+/=]+)'/);
  if (!m) die('could not find the worker inside vosk.js');
  let worker = Buffer.from(m[1], 'base64').toString('latin1');
  // The packed worker starts with a one-line loader comment; the browser runs what follows it.
  worker = worker.slice(worker.indexOf('\n', 10) + 1);

  const wasmStart = worker.indexOf('wasmBinaryFile="data:application/octet-stream;base64,');
  if (wasmStart < 0) die('could not find the embedded WebAssembly');
  const b64Start = worker.indexOf(',', wasmStart) + 1;
  const b64End = worker.indexOf('"', b64Start);
  const wasm = Buffer.from(worker.slice(b64Start, b64End), 'base64');
  if (wasm.subarray(0, 4).toString('latin1') !== '\0asm') die('embedded WebAssembly looks wrong');
  worker = worker.slice(0, wasmStart) + 'wasmBinaryFile="vosk.wasm"' + worker.slice(b64End + 1);

  // Upstream fix: the worker's little async helper kept going after a step failed, and
  // crashed reading the missing result. It now stops once it has reported the failure.
  const helperBug = 'try{result=iterator.next(value);}catch(err){reject(err);}';
  if (!worker.includes(helperBug)) die('could not find the async helper');
  worker = worker.replace(helperBug, 'try{result=iterator.next(value);}catch(err){reject(err);return;}');

  const dlStart = worker.indexOf('function download(url,path){');
  const dlEnd = worker.indexOf('function extract(archivePath');
  if (dlStart < 0 || dlEnd < 0) die('could not find the model download function');
  worker = worker.slice(0, dlStart) + DOWNLOAD + worker.slice(dlEnd);

  const header = `/* Vosk speech recognition worker, from ${ENGINE.name}@${ENGINE.version} (Apache-2.0, https://github.com/ccoreilly/vosk-browser).\n`
    + ` * Built by product/tools/build-speech.mjs: WebAssembly moved to vosk.wasm; the model download checks every part's SHA-256. */\n`;
  fs.mkdirSync(ENGINE.dir, { recursive: true });
  fs.writeFileSync(path.join(ENGINE.dir, 'vosk-worker.js'), header + worker);
  fs.writeFileSync(path.join(ENGINE.dir, 'vosk.wasm'), wasm);
  return { worker: Buffer.byteLength(header + worker, 'latin1'), wasm: wasm.length };
}

// The replacement download: a manifest, then each part, each checked before it is written.
// The replacement download: a manifest, then each part, each checked before it is written.
// Progress is reported every 256 KB (on a slow connection a 20 MB part is a long wait).
// Parts are fetched with no-store: the engine keeps its own unpacked copy, so the browser
// needn't keep a second 28 MB copy in its cache.
const DOWNLOAD = `function download(url,path){return async(function*(){`
  + `const lastSlashIdx=path.lastIndexOf("/");const dir=path.substring(0,lastSlashIdx);if(dir!==""){FS.mkdirTree(dir);}`
  + `const base=new URL(url);`
  + `const mres=yield fetch(base.href,{credentials:"same-origin",cache:"no-cache"});`
  + `if(!mres.ok){throw new Error("HTTP error! status: "+mres.status)}`
  + `const manifest=yield mres.json();`
  + `if(!manifest||!Array.isArray(manifest.parts)||!manifest.parts.length||!/^[0-9a-f]{64}$/.test(manifest.sha256||"")){throw new Error("The speech model's list of parts is not valid")}`
  + `const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");`
  + `const tell=(n,extra)=>self.postMessage(Object.assign({event:"progress",loaded:n,total:manifest.size},extra||{}));`
  + `const file=FS.open(path,"w");let loaded=0,told=0;`
  + `try{for(const part of manifest.parts){`
  + `const pu=new URL(part.file,base);`
  + `if(pu.origin!==base.origin||!/^[\\w.-]+$/.test(part.file)){throw new Error("Speech model parts must come from this site")}`
  + `const r=yield fetch(pu.href,{credentials:"same-origin",cache:"no-store"});`
  + `if(!r.ok){throw new Error("HTTP error! status: "+r.status)}`
  + `const chunks=[];let got=0;`
  + `if(r.body&&r.body.getReader){const reader=r.body.getReader();while(true){const rv=yield reader.read();if(rv.done){break}`
  + `chunks.push(rv.value);got+=rv.value.length;if(got>part.size){throw new Error("A part of the speech model is too big")}`
  + `if(loaded+got-told>=262144){told=loaded+got;tell(told);}}}`
  + `else{const whole=new Uint8Array(yield r.arrayBuffer());chunks.push(whole);got=whole.length;}`
  + `const bytes=new Uint8Array(got);let at=0;for(const c of chunks){bytes.set(c,at);at+=c.length;}`
  + `if(got!==part.size||hex(yield crypto.subtle.digest("SHA-256",bytes))!==part.sha256){throw new Error("A part of the speech model failed its check")}`
  + `FS.write(file,bytes,0,bytes.length);loaded+=bytes.length;tell(loaded);`
  + `}}finally{FS.close(file);}`
  + `if(loaded!==manifest.size){throw new Error("The speech model is incomplete")}`
  + `tell(loaded,{unpacking:true});`
  + `})}`;

// ---- 2. the model ---------------------------------------------------------------------
// A small zip reader (stored and deflated entries), enough for the model's zip.
function readZip(buf) {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) die('not a zip file');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const files = [];
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) die('bad zip directory');
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24);
    const nlen = buf.readUInt16LE(p + 28), elen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), lho = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nlen);
    p += 46 + nlen + elen + clen;
    if (name.endsWith('/')) continue;
    const lnlen = buf.readUInt16LE(lho + 26), lelen = buf.readUInt16LE(lho + 28);
    const raw = buf.subarray(lho + 30 + lnlen + lelen, lho + 30 + lnlen + lelen + csize);
    const data = method === 0 ? Buffer.from(raw) : method === 8 ? zlib.inflateRawSync(raw) : die(`unsupported zip method ${method}`);
    if (data.length !== usize) die(`bad size for ${name}`);
    files.push({ name, data });
  }
  return files;
}

// The output word list from an OpenFst binary file's header.
function fstWordList(buf) {
  let p = 0;
  const i32 = () => { const v = buf.readInt32LE(p); p += 4; return v; };
  const i64 = () => { const v = Number(buf.readBigInt64LE(p)); p += 8; return v; };
  const str = () => { const n = i32(); const v = buf.toString('utf8', p, p + n); p += n; return v; };
  if (i32() !== 2125659606) die('Gr.fst is not an OpenFst file');
  str(); str(); i32();                      // fst type, arc type, version
  const flags = i32(); p += 8; i64(); i64(); i64();   // properties, start, states, arcs
  const symbols = () => {
    if (i32() !== 2125658996) die('bad symbol table in Gr.fst');
    str(); i64();
    const n = i64(), out = [];
    for (let k = 0; k < n; k++) { const w = str(); out.push([w, i64()]); }
    return out;
  };
  let isyms = null, osyms = null;
  if (flags & 1) isyms = symbols();
  if (flags & 2) osyms = symbols();
  const list = osyms || isyms;
  if (!list || list.length < 1000) die('no word list in Gr.fst');
  return list;
}

// A reproducible ustar archive: sorted names, fixed owner, time and modes.
function tar(files) {
  const blocks = [];
  const header = (name, size, type) => {
    if (Buffer.byteLength(name) > 100) die(`name too long for tar: ${name}`);
    const h = Buffer.alloc(512);
    h.write(name, 0, 'utf8');
    h.write(type === '5' ? '0000755\0' : '0000644\0', 100);
    h.write('0000000\0', 108); h.write('0000000\0', 116);
    h.write(size.toString(8).padStart(11, '0') + '\0', 124);
    h.write('00000000000\0', 136);
    h.write('        ', 148);
    h.write(type, 156);
    h.write('ustar\0', 257); h.write('00', 263);
    let sum = 0; for (const b of h) sum += b;
    h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148);
    return h;
  };
  const dirs = new Set();
  for (const f of files) { const parts = f.name.split('/'); for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/') + '/'); }
  const entries = [...[...dirs].map(d => ({ name: d, dir: true })), ...files].sort((a, b) => (a.name < b.name ? -1 : 1));
  for (const e of entries) {
    if (e.dir) { blocks.push(header(e.name, 0, '5')); continue; }
    blocks.push(header(e.name, e.data.length, '0'), e.data);
    const pad = (512 - (e.data.length % 512)) % 512;
    if (pad) blocks.push(Buffer.alloc(pad));
  }
  blocks.push(Buffer.alloc(1024));
  return Buffer.concat(blocks);
}

function buildModel(zipPath, { keepLm }) {
  const zip = fs.readFileSync(zipPath);
  if (sha256(zip) !== MODEL.zipSha256) die(`${path.basename(zipPath)} does not match the pinned SHA-256. Download it again from alphacephei.com.`);
  let files = readZip(zip);
  // Hearth always tells the recogniser which words to listen for (the page's words),
  // so the general English language model (graph/Gr.fst, used for free dictation)
  // is left out unless asked for. It is the biggest file in the model. Vosk still
  // needs the model's word list, which lives inside Gr.fst's header: it's written
  // out as graph/words.txt, the file Vosk reads when Gr.fst isn't there.
  if (!keepLm) {
    const gr = files.find(f => f.name.endsWith('/graph/Gr.fst'));
    if (!gr) die('graph/Gr.fst not found in the model');
    const words = fstWordList(gr.data);
    files = files.filter(f => f !== gr);
    files.push({ name: gr.name.replace(/Gr\.fst$/, 'words.txt'), data: Buffer.from(words.map(([w, k]) => `${w} ${k}`).join('\n') + '\n', 'utf8') });
  }
  const gz = zlib.gzipSync(tar(files), { level: 9 });   // gzip header has no name or time: reproducible
  fs.rmSync(MODEL.dir, { recursive: true, force: true });
  fs.mkdirSync(MODEL.dir, { recursive: true });
  const parts = [];
  for (let off = 0, i = 0; off < gz.length; off += PART_SIZE, i++) {
    const chunk = gz.subarray(off, Math.min(gz.length, off + PART_SIZE));
    const file = `part-${i}.bin`;
    fs.writeFileSync(path.join(MODEL.dir, file), chunk);
    parts.push({ file, size: chunk.length, sha256: sha256(chunk) });
  }
  const manifest = {
    model: MODEL.name + (keepLm ? '' : ' (without the general language model)'),
    license: 'Apache-2.0',
    source: 'https://alphacephei.com/vosk/models',
    sourceSha256: MODEL.zipSha256,
    format: 'tar.gz',
    size: gz.length,
    sha256: sha256(gz),
    unpacked: files.reduce((n, f) => n + f.data.length, 0),
    parts,
  };
  fs.writeFileSync(path.join(MODEL.dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  return manifest;
}

// Apache-2.0 asks for the licence text and a notice of where things came from.
function notices() {
  const licence = fs.readFileSync(path.join(HERE, 'licenses', 'Apache-2.0.txt'));
  fs.writeFileSync(path.join(ENGINE.dir, 'LICENSE.txt'), licence);
  fs.writeFileSync(path.join(ENGINE.dir, 'NOTICE.txt'), `Vosk speech recognition engine for the browser\n`
    + `From ${ENGINE.name}@${ENGINE.version}, https://github.com/ccoreilly/vosk-browser, (c) Ciaran O'Reilly, Apache License 2.0.\n`
    + `Built on Vosk (https://alphacephei.com/vosk, (c) Alpha Cephei Inc, Apache License 2.0) and Kaldi (https://kaldi-asr.org, Apache License 2.0).\n`
    + `Changed by Hearth (product/tools/build-speech.mjs): WebAssembly moved to its own file; the model download checks every\n`
    + `part against its SHA-256 and reports progress; the async helper stops after a failure.\n`);
  fs.writeFileSync(path.join(MODEL.dir, 'LICENSE.txt'), licence);
  fs.writeFileSync(path.join(MODEL.dir, 'NOTICE.txt'), `Speech model: ${MODEL.name}\n`
    + `(c) 2020 Alpha Cephei Inc, Apache License 2.0. From https://alphacephei.com/vosk/models (SHA-256 of the original zip: ${MODEL.zipSha256}).\n`
    + `Changed by Hearth (product/tools/build-speech.mjs): the general language model (graph/Gr.fst) is left out, and its word\n`
    + `list is written to graph/words.txt; repacked as a .tar.gz in parts.\n`);
}

const args = process.argv.slice(2);
const zipPath = args.find(a => !a.startsWith('--'));
if (!zipPath) die('usage: node tools/build-speech.mjs <vosk-model-small-en-us-0.15.zip> [--keep-lm]');
const engine = buildEngine();
const model = buildModel(zipPath, { keepLm: args.includes('--keep-lm') });
notices();
console.log(`engine: worker ${(engine.worker / 1e3).toFixed(0)} KB, wasm ${(engine.wasm / 1e6).toFixed(2)} MB → ${path.relative(APP, ENGINE.dir)}`);
console.log(`model: ${(model.size / 1e6).toFixed(1)} MB download in ${model.parts.length} part(s), ${(model.unpacked / 1e6).toFixed(1)} MB unpacked → ${path.relative(APP, MODEL.dir)}`);
console.log(`model sha256 ${model.sha256}`);
