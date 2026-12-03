// Takes the store screenshots from the real app, with the demo family, at the sizes
// each store asks for:
//   store/screenshots/ios/<lang>/N-name.png       1320 x 2868 (iPhone 6.9")
//   store/screenshots/android/<lang>/N-name.png   1080 x 2160 (phone; Google Play allows up to 2:1)
//
//   node product/server/server.mjs   (in another terminal, from the repository root)
//   node store-shots.mjs [http://127.0.0.1:8787]

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const B = process.argv[2] || 'http://127.0.0.1:8787';

const DEVICES = [
  ['ios', { width: 440, height: 956, deviceScaleFactor: 3, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }],
  ['android', { width: 360, height: 720, deviceScaleFactor: 3, userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' }],
];

async function shots(device, opts, lang) {
  const dir = path.join(HERE, 'store', 'screenshots', device, lang);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: opts.width, height: opts.height }, deviceScaleFactor: opts.deviceScaleFactor, userAgent: opts.userAgent, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  // Store screenshots show the app as people will have it: installed (no "add to home screen" card).
  await ctx.addInitScript(() => {
    window.speechSynthesis && (window.speechSynthesis.speak = () => {});
    try { localStorage.setItem('hearth.install.later', String(Date.now() + 864e5 * 30)); } catch { /* ignore */ }
  });
  const pg = await ctx.newPage();
  let n = 0;
  const snap = async name => { await pg.waitForTimeout(500); await pg.screenshot({ path: path.join(dir, `${++n}-${name}.png`) }); };

  await pg.goto(`${B}/product/?demo`);
  await pg.waitForSelector('main#app .tonight');
  await pg.evaluate(l => { const s = JSON.parse(localStorage.getItem('hearth.v1')); s.family.lang = l; s.settings.mic = 'tap'; localStorage.setItem('hearth.v1', JSON.stringify(s)); }, lang);
  await pg.goto(`${B}/product/#/home`); await pg.reload();
  await pg.waitForSelector('main#app .tonight');
  await snap('tonight');

  // Practice: a word opens into its sounds
  await pg.click('main#app .tonight .btn.primary');
  await pg.waitForSelector('main#app .page-text .w');
  const words = await pg.$$('main#app .page-text .w:not(.name)');
  await words[Math.min(2, words.length - 1)].click();
  await pg.waitForSelector('.hint');
  await snap('help-with-a-word');

  // Story time, with tonight's question
  await pg.goto(`${B}/product/#/home`); await pg.waitForSelector('main#app .tonight');
  await pg.click('main#app .tonight .btn.ghost >> nth=0');
  await pg.waitForSelector('main#app .page-text .w');
  await pg.click('main#app button.mic');
  await pg.waitForSelector('main#app .talk');
  await snap('story-time');

  // Picture night
  await pg.goto(`${B}/product/#/home`); await pg.waitForSelector('main#app .pic-link');
  await pg.click('main#app .pic-link');
  await pg.waitForSelector('.pic-q');
  await snap('picture-night');

  // The sky of sounds
  await pg.evaluate(() => { location.hash = '#/sky'; });
  await pg.waitForSelector('main#app h2, main#app .sky');
  await snap('your-sky');

  // Goodnight and a sticker
  await pg.goto(`${B}/product/#/home`); await pg.waitForSelector('main#app .tonight');
  await pg.click('main#app .tonight .btn.ghost >> nth=0');
  await pg.waitForSelector('main#app .page-text');
  for (let k = 0; k < 14; k++) {
    if (await pg.$('.goodnight')) break;
    const mic = await pg.$('main#app button.mic'); if (mic) await mic.click();
    const next = await pg.$('main#app .ctl.next'); if (next) await next.click();
    await pg.waitForTimeout(150);
  }
  await pg.waitForSelector('.goodnight');
  await snap('goodnight');

  await browser.close();
  return n;
}

for (const [device, opts] of DEVICES) for (const lang of ['en', 'es']) {
  const n = await shots(device, opts, lang);
  console.log(`  ${device}/${lang}: ${n} screenshots (${opts.width * opts.deviceScaleFactor} x ${opts.height * opts.deviceScaleFactor})`);
}
