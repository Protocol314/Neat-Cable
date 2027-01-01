import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { parseChallenge } from '../src/share/challengeLink.js';

const dist = new URL('../dist/', import.meta.url);
const assetDir = new URL('assets/', dist);
const index = readFileSync(new URL('index.html', dist), 'utf8');
const entry = index.match(/<script\b[^>]*\btype="module"[^>]*\bsrc="(\.\/assets\/[^"]+\.js)"/i)?.[1];
assert(entry && existsSync(new URL(entry, dist)), 'the HTML must load a bundled entry from a relative path');
assert.match(index, /script-src 'self';/);
assert.match(index, /connect-src 'self';/);

// Keep the public release links and the installable build on the same version.
const readRoot = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const { version } = JSON.parse(readRoot('package.json'));
const lock = JSON.parse(readRoot('package-lock.json'));
assert.equal(lock.version, version);
assert.equal(lock.packages[''].version, version);
const tag = 'v' + version;
const releases = 'https://github.com/Protocol314/Neat-Cable/releases/tag/';
for (const file of ['README.md', 'README-KR.md']) {
  const readme = readRoot(file);
  const sample = readme.match(/\]\((https:\/\/[^)\s]+#challenge\/v1\/workshop\/[^)\s]+)\)/)?.[1];
  assert(sample, file + ' is missing its playable workshop example');
  const url = new URL(sample);
  assert.equal(url.origin + '/', index.match(/<link rel="canonical" href="([^"]+)"/)?.[1]);
  const challenge = parseChallenge(url.hash);
  assert(challenge?.spec.workshop === 'synth' && challenge.targetMs == null, file + ' has a stale synth challenge');
  const badge = readme.split('\n').find(line => line.includes('img.shields.io/badge/release-'));
  assert(badge?.includes('release-' + tag + '-') && badge.includes('](' + releases + tag + ')'),
    file + ' must link the ' + tag + ' release badge to its notes');
}
const metadata = index.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
assert.equal(JSON.parse(metadata).softwareVersion, version);
const menu = readdirSync(assetDir).find(name => /^menu-.*\.js$/.test(name));
assert(menu, 'missing menu chunk');
const menuCode = readFileSync(new URL(menu, assetDir), 'utf8');
assert(menuCode.includes(version) && menuCode.includes(releases), 'wrong menu version or release URL');
assert(menuCode.includes('WORKSHOPS'), 'missing workshop menu entry');
console.log('Verified ' + tag + ' in the package lock, READMEs, structured data and game menu.');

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
