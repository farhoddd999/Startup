// Checks the store texts in listing.md against each store's limits.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const md = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'listing.md'), 'utf8');
const fields = Object.fromEntries([...md.matchAll(/<!-- field: (\w+) -->\n([\s\S]*?)\n<!-- end -->/g)].map(m => [m[1], m[2]]));
// [field, limit, what, count in bytes (App Store keywords) or characters]
const LIMITS = [
  ['name', 30, 'Store name (Google Play title and App Store name)'], ['name_es', 30, 'Store name, Spanish'],
  ['play_short', 80, 'Google Play short description'], ['play_short_es', 80, 'Google Play short description, Spanish'],
  ['ios_subtitle', 30, 'App Store subtitle'], ['ios_subtitle_es', 30, 'App Store subtitle, Spanish'],
  ['ios_promo', 170, 'App Store promotional text'], ['ios_promo_es', 170, 'App Store promotional text, Spanish'],
  ['ios_keywords', 100, 'App Store keywords', true], ['ios_keywords_es', 100, 'App Store keywords, Spanish', true],
  ['description', 4000, 'Description (both stores)'], ['description_es', 4000, 'Description, Spanish'],
];
let bad = 0;
for (const [key, limit, what, bytes] of LIMITS) {
  const text = fields[key];
  if (text === undefined) { console.log(`✗ ${what}: missing`); bad++; continue; }
  const n = bytes ? Buffer.byteLength(text, 'utf8') : [...text].length;
  const ok = n <= limit;
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} ${what}: ${n}/${limit}${bytes ? ' bytes' : ''}`);
}
process.exit(bad ? 1 : 0);
