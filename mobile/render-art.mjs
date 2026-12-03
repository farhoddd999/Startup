// Renders the store apps' artwork from the Hearth mark, with the browser Playwright uses:
//   ios/resources/AppIcon-1024.png     iPhone app icon (no transparency, as Apple requires)
//   ios/resources/splash-2732.png      iPhone launch screen
//   store/icon-512.png                 Google Play icon
//   store/feature-graphic.png          Google Play feature graphic (1024 x 500)
//
//   node render-art.mjs     (needs Playwright with Chromium)

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const { MARK_SVG } = await import(pathToFileURL(path.join(ROOT, 'product', 'js', 'brand.js')).href);
const NAVY = '#1E2A47', CREAM = '#FFF8EE';
const mark = px => MARK_SVG.replace('width="220" height="220"', `width="${px}" height="${px}"`);
// The brand fonts, embedded (a page built in memory can't load files from disk).
const fontCss = fs.readFileSync(path.join(ROOT, 'product', 'assets', 'fonts', 'fonts.css'), 'utf8')
  .replace(/url\(['"]?([^'")]+)['"]?\)/g, (m, u) => `url("data:font/woff2;base64,${fs.readFileSync(path.join(ROOT, 'product', 'assets', 'fonts', path.basename(u))).toString('base64')}")`);

// The mark sits where it does in the existing 512 px icon: 52% wide, centred.
const icon = size => `<body style="margin:0;width:${size}px;height:${size}px;background:${NAVY};position:relative">
  <div style="position:absolute;left:${size * 0.1667}px;top:${size * 0.1807}px">${mark(size * 0.666)}</div></body>`;
const splash = size => `<body style="margin:0;width:${size}px;height:${size}px;background:${CREAM};display:grid;place-items:center">${mark(size * 0.16)}</body>`;
const feature = `<style>${fontCss}</style><body style="margin:0;width:1024px;height:500px;background:${NAVY};color:#FFF6E9;display:flex;align-items:center;gap:44px;padding:0 70px;box-sizing:border-box;font-family:'Fraunces','Atkinson Hyperlegible',Georgia,serif">
  <div>${mark(230)}</div>
  <div><div style="font-size:74px;font-weight:700;letter-spacing:-.01em;line-height:1">Hearth</div>
  <div style="font-family:'Atkinson Hyperlegible',system-ui,sans-serif;font-size:34px;line-height:1.3;margin-top:18px;max-width:560px;opacity:.92">Practise tonight’s bedtime story on your own. Then read it to your child.</div></div></body>`;

const jobs = [
  ['ios/resources/AppIcon-1024.png', icon(1024), 1024, 1024],
  ['ios/resources/splash-2732.png', splash(2732), 2732, 2732],
  ['store/icon-512.png', icon(512), 512, 512],
  ['store/feature-graphic.png', feature, 1024, 500],
];
const browser = await chromium.launch();
for (const [file, html, width, height] of jobs) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"></head>${html}</html>`);
  await page.evaluate(async () => { await Promise.all([...document.fonts].map(f => f.load().catch(() => {}))); await document.fonts.ready; });
  fs.mkdirSync(path.dirname(path.join(HERE, file)), { recursive: true });
  await page.screenshot({ path: path.join(HERE, file), omitBackground: false });
  await page.close();
  console.log(`  ${file}`);
}
await browser.close();
