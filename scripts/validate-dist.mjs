import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { extname, join } from 'node:path';

const dist = new URL('../dist/', import.meta.url);
const assetDir = new URL('assets/', dist);
const index = readFileSync(new URL('index.html', dist), 'utf8');
const entry = index.match(/<script\b[^>]*\btype="module"[^>]*\bsrc="(\.\/assets\/[^"]+\.js)"/i)?.[1];
assert(entry && existsSync(new URL(entry, dist)), 'the HTML must load a bundled entry from a relative path');
assert.match(index, /script-src 'self';/);
assert.match(index, /connect-src 'self';/);

for (const name of ['404.html', 'favicon.svg', 'og.jpg', 'robots.txt', 'sitemap.xml', 'site.webmanifest', '_headers']) {
  assert(existsSync(new URL(name, dist)), 'missing public asset: ' + name);
}
const headers = readFileSync(new URL('_headers', dist), 'utf8');
assert.match(headers, /Content-Security-Policy:[^\n]+frame-ancestors 'none'/);
assert.match(headers, /X-Content-Type-Options: nosniff/);
for (const name of ['init-ga.js', '.env', '.git', 'src', 'package.json']) {
  assert(!existsSync(new URL(name, dist)), 'unexpected public file: ' + name);
}
const manifest = JSON.parse(readFileSync(new URL('site.webmanifest', dist), 'utf8'));
assert.equal(manifest.start_url, './');
assert(!Object.hasOwn(manifest, 'orientation'), 'both device orientations should be available');

const textExtensions = new Set(['.html', '.css', '.js', '.json', '.svg', '.txt', '.webmanifest', '.xml']);
const longDash = /\u2014|&mdash;|&#0*8212;|&#x0*2014;|\\u(?:2014|\{0*2014\})|\\(?:002014|0?2014(?![\da-f]))/i;
for (const file of readdirSync(dist, { recursive: true, withFileTypes: true })) {
  if (!file.isFile() || !(file.name === '_headers' || textExtensions.has(extname(file.name)))) continue;
  const path = join(file.parentPath, file.name);
  assert(!longDash.test(readFileSync(path, 'utf8')), 'em dash in ' + path);
}

const tracker = /googletagmanager\.com|google-analytics\.com|doubleclick\.net|init-ga\.js/i;
assert(!tracker.test(index), 'analytics reference in the HTML');
for (const asset of readdirSync(assetDir)) {
  assert(!asset.endsWith('.map'), 'unexpected public source map: ' + asset);
  if (asset.endsWith('.js')) {
    assert(!tracker.test(readFileSync(new URL(asset, assetDir), 'utf8')), 'analytics reference in ' + asset);
  }
}
console.log('Verified the relative entry, public assets, Workers headers, CSP, orientation, punctuation, and no analytics in dist.');
