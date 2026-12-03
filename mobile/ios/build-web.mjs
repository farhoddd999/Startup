// Builds the files inside Hearth's iPhone app (mobile/ios/www) from the same app the
// website serves (product/). Differences from the website:
//   - the speech pack is inside the app, so private listening needs no download;
//   - Capacitor's small library is added, for sharing files and the bedtime reminder;
//   - the security policy is set in the page (there is no web server to send headers);
//   - links that go to the website (privacy policy, help) use its full address.
//
//   node build-web.mjs            (then: npx cap sync ios)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const SRC = path.join(ROOT, 'product');
const OUT = path.join(HERE, 'www');
const APP = JSON.parse(fs.readFileSync(path.join(ROOT, 'mobile', 'app.json'), 'utf8'));

const site = String(process.env.HEARTH_SITE_URL || APP.siteUrl || '').replace(/\/$/, '');
if (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(site) && !process.argv.includes('--no-site')) {
  console.error('mobile/app.json needs siteUrl (the website\'s https address): the app links to its privacy policy and help pages.');
  console.error('(For a quick local try-out only: node build-web.mjs --no-site)');
  process.exit(1);
}

// What the app needs, and nothing else (no server, tests, tools, studio or dashboard).
const PARTS = ['index.html', 'manifest.webmanifest', 'js', 'engine', 'css', 'data', 'assets', 'vendor', 'models'];
fs.rmSync(OUT, { recursive: true, force: true });
for (const p of PARTS) fs.cpSync(path.join(SRC, p), path.join(OUT, p), { recursive: true });

// Capacitor's library, loaded only inside the iPhone app (see product/js/native.js).
fs.mkdirSync(path.join(OUT, 'vendor', 'capacitor'), { recursive: true });
fs.copyFileSync(path.join(HERE, 'node_modules', '@capacitor', 'core', 'dist', 'index.js'), path.join(OUT, 'vendor', 'capacitor', 'core.js'));

// The release channel and the website's address.
const cfgFile = path.join(OUT, 'js', 'config.js');
let cfg = fs.readFileSync(cfgFile, 'utf8');
cfg = cfg.replace(/export const CHANNEL = '[^']*';/, `export const CHANNEL = '${APP.channel === 'release' ? 'release' : 'test'}';`)
  .replace(/export const SITE_URL = '[^']*';/, `export const SITE_URL = '${site}';`);
if (!cfg.includes('export const CHANNEL') || !cfg.includes('export const SITE_URL')) throw new Error('product/js/config.js is out of date: run node site/build.mjs first');
fs.writeFileSync(cfgFile, cfg);

// The same strict policy as the website: only the app's own files run. (The speech
// engine's worker has no page policy of its own here, which it needs to compile.)
const CSP = ["default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
  "media-src 'self' blob:", "font-src 'self'", "connect-src 'self'", "worker-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'none'"].join('; ');
const indexFile = path.join(OUT, 'index.html');
const html = fs.readFileSync(indexFile, 'utf8');
if (!html.includes('<meta charset="utf-8">')) throw new Error('index.html has changed: put the policy after the charset');
fs.writeFileSync(indexFile, html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="${CSP}">`)
  .replace(/\s*<link rel="manifest"[^>]*>/, ''));   // no "install this web app" inside an app

const size = dir => fs.readdirSync(dir, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(path.join(dir, e.name)) : fs.statSync(path.join(dir, e.name)).size), 0);
console.log(`iPhone app files: ${(size(OUT) / 1e6).toFixed(1)} MB in mobile/ios/www (channel: ${APP.channel || 'test'}${site ? `, site: ${site}` : ', no site address'})`);
