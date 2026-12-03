// Generates Hearth's Android app (a Trusted Web Activity) with Google's Bubblewrap.
//
// The app opens https://<siteUrl>/product/ in Chrome itself, full screen. Everything
// works exactly as on the website, and updates go live with the website. Android
// checks /.well-known/assetlinks.json on the site to allow full screen (see README).
//
//   node android/generate.mjs        writes android/twa-manifest.json and android/project/
//
// Settings come from mobile/app.json and the app's web manifest. Icons come from
// product/assets (served to Bubblewrap from a small local server while it runs).

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TwaGenerator, TwaManifest, ConsoleLog } from '@bubblewrap/core';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const APP = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'app.json'), 'utf8'));
const WEB = JSON.parse(fs.readFileSync(path.join(ROOT, 'product', 'manifest.webmanifest'), 'utf8'));
const OUT = path.join(HERE, 'project');

const site = (APP.siteUrl || '').replace(/\/$/, '');
let host = '';
try { host = new URL(site).host; } catch { /* not set yet */ }
if (!host) {
  host = 'hearth.example';
  console.warn('⚠ mobile/app.json has no siteUrl yet. Using hearth.example: fine for a test build, but set the real address before building for Google Play.');
}
if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(APP.packageId)) throw new Error(`packageId "${APP.packageId}" isn't a valid Android package name`);

// Serve the icons to Bubblewrap from this repository while it generates the project.
const server = http.createServer((req, res) => {
  const name = path.basename(new URL(req.url, 'http://x').pathname);
  if (name === 'manifest.webmanifest') { res.writeHead(200, { 'content-type': 'application/manifest+json' }); res.end(JSON.stringify(WEB)); return; }
  const file = path.join(ROOT, 'product', 'assets', name);
  if (!/^[\w.-]+\.png$/.test(name) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': 'image/png' });
  fs.createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const local = `http://127.0.0.1:${server.address().port}`;

const base = {
  packageId: APP.packageId,
  host,
  name: APP.storeName || WEB.name,
  launcherName: APP.appName || WEB.short_name,
  display: 'standalone',
  themeColor: WEB.theme_color,
  themeColorDark: '#161E36',
  navigationColor: WEB.theme_color,
  navigationColorDark: '#161E36',
  navigationDividerColor: WEB.theme_color,
  navigationDividerColorDark: '#161E36',
  backgroundColor: WEB.background_color,
  enableNotifications: false,
  startUrl: '/product/',
  splashScreenFadeOutDuration: 300,
  signingKey: { path: './upload.keystore', alias: 'upload' },
  appVersionCode: APP.versionCode || 1,
  appVersion: APP.versionName || '0.1.0',
  shortcuts: (WEB.shortcuts || []).map(s => ({ name: s.name, shortName: s.short_name, url: `/product/${s.url.replace(/^\.\//, '')}`, chosenIconUrl: `${local}/icon-192.png` })),
  generatorApp: 'hearth/android/generate.mjs (bubblewrap-core)',
  webManifestUrl: `https://${host}/product/manifest.webmanifest`,
  fallbackType: 'customtabs',
  enableSiteSettingsShortcut: true,
  fullScopeUrl: `https://${host}/product/`,
  minSdkVersion: 24,
  orientation: 'portrait',
  fingerprints: (APP.androidCertSha256 || []).map(value => ({ value })),
};

const manifest = new TwaManifest({ ...base, iconUrl: `${local}/icon-512.png`, maskableIconUrl: `${local}/icon-512.png`, webManifestUrl: `${local}/manifest.webmanifest` });
const problem = manifest.validate();
if (problem) { server.close(); throw new Error(problem); }

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
await new TwaGenerator().createTwaProject(OUT, manifest, new ConsoleLog('android'));
server.closeAllConnections(); server.close();

// The project must point at the real website, not the local server used above.
const gradleFile = path.join(OUT, 'app', 'build.gradle');
fs.writeFileSync(gradleFile, fs.readFileSync(gradleFile, 'utf8').split(local).join(`https://${host}/product`).replace(`https://${host}/product/icon-`, `https://${host}/product/assets/icon-`));
for (const f of walk(OUT)) if (/\.(gradle|xml|json|java|kt|properties)$/.test(f) && fs.readFileSync(f, 'utf8').includes(local)) throw new Error(`${f} still mentions the local server`);
function walk(d) { return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])); }

// The record of what was generated, with the real icon addresses (for the Bubblewrap CLI too).
const record = { ...base, iconUrl: `https://${host}/product/assets/icon-512.png`, maskableIconUrl: `https://${host}/product/assets/icon-512.png`,
  shortcuts: base.shortcuts.map(s => ({ ...s, chosenIconUrl: `https://${host}/product/assets/icon-192.png` })) };
fs.writeFileSync(path.join(HERE, 'twa-manifest.json'), JSON.stringify(record, null, 2) + '\n');
console.log(`Android project for ${APP.packageId} (${host}) written to mobile/android/project`);
