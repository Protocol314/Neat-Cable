import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const dist = new URL('../dist/', import.meta.url);
const assetDir = new URL('assets/', dist);
const index = readFileSync(new URL('index.html', dist), 'utf8');
const entry = index.match(/<script\b[^>]*\btype="module"[^>]*\bsrc="(\.\/assets\/[^"]+\.js)"/i)?.[1];
assert(entry && existsSync(new URL(entry, dist)), 'the HTML must load a bundled entry relative to the Pages path');
assert.match(index, /script-src 'self';/);
assert.match(index, /connect-src 'self';/);

for (const name of ['404.html', 'favicon.svg', 'og.jpg', 'robots.txt', 'sitemap.xml', 'site.webmanifest']) {
  assert(existsSync(new URL(name, dist)), 'missing public asset: ' + name);
}
for (const name of ['init-ga.js', '.env', '.git', 'src', 'package.json']) {
  assert(!existsSync(new URL(name, dist)), 'unexpected public file: ' + name);
}
const manifest = JSON.parse(readFileSync(new URL('site.webmanifest', dist), 'utf8'));
assert.equal(manifest.start_url, './');
assert(!Object.hasOwn(manifest, 'orientation'), 'both device orientations should be available');

const tracker = /googletagmanager\.com|google-analytics\.com|doubleclick\.net|init-ga\.js/i;
assert(!tracker.test(index), 'analytics reference in the HTML');
for (const asset of readdirSync(assetDir)) {
  assert(!asset.endsWith('.map'), 'unexpected public source map: ' + asset);
  if (asset.endsWith('.js')) {
    assert(!tracker.test(readFileSync(new URL(asset, assetDir), 'utf8')), 'analytics reference in ' + asset);
  }
}
console.log('Verified Pages-relative entry, public assets, CSP, orientation, and no analytics in dist.');
