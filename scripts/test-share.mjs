import assert from 'node:assert/strict';
import test from 'node:test';
import { canShareImage, copyResultText, downloadBlob, getPlayUrl, shareImage } from '../src/share/share.js';

const png = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
const publicUrl = 'https://protocol314.github.io/Neat-Cable/';

class BrowserFile extends Blob {
  constructor(parts, name, options) {
    super(parts, options);
    this.name = name;
  }
}

function replaceProperty(t, target, name, value) {
  const previous = Object.getOwnPropertyDescriptor(target, name);
  Object.defineProperty(target, name, { value, configurable: true });
  t.after(() => {
    if (previous) Object.defineProperty(target, name, previous);
    else delete target[name];
  });
}

function replaceGlobal(t, name, value) {
  replaceProperty(t, globalThis, name, value);
}

test('uses the published HTTPS canonical rather than the preview location', (t) => {
  const canonical = { href: 'https://example.com/games/neat-cable/' };
  replaceGlobal(t, 'document', {
    querySelector(selector) {
      assert.equal(selector, 'link[rel="canonical"]');
      return canonical;
    },
  });
  assert.equal(getPlayUrl(), canonical.href);
  canonical.href = 'data:text/plain,preview';
  assert.equal(getPlayUrl(), publicUrl);
  canonical.href = 'https://first:pass@example.com/';
  assert.equal(getPlayUrl(), publicUrl);
});

test('checks the PNG file and calls native sharing without crossing an async boundary first', async (t) => {
  const calls = [];
  replaceGlobal(t, 'File', BrowserFile);
  replaceGlobal(t, 'navigator', {
    canShare(data) {
      assert.deepEqual(Object.keys(data), ['files']);
      assert.equal(data.files[0].name, 'neat-cable.png');
      assert.equal(data.files[0].type, 'image/png');
      assert.equal(data.files[0].size, png.size);
      calls.push('checked');
      return true;
    },
    share(data) {
      assert.equal(data.url, publicUrl);
      assert.equal(data.title, 'Neat-Cable');
      assert.equal(data.text, 'First Boot · 00:01.2');
      assert.equal(data.files.length, 1);
      calls.push('native share');
      return Promise.resolve();
    },
  });
  const result = shareImage(png, { title: 'Neat-Cable', text: 'First Boot · 00:01.2', url: publicUrl });
  assert.deepEqual(calls, ['checked', 'native share']);
  assert.equal(await result, 'shared');
  assert.equal(canShareImage(png), true);
});

test('treats the cancelled share as neutral and does not fall back automatically', async (t) => {
  replaceGlobal(t, 'File', BrowserFile);
  replaceGlobal(t, 'navigator', {
    canShare: () => true,
    async share() { throw new DOMException('Closed', 'AbortError'); },
    get clipboard() { assert.fail('Native cancellation should leave the clipboard untouched'); },
  });
  replaceGlobal(t, 'document', { createElement: () => assert.fail('Unexpected implicit download') });
  assert.equal(await shareImage(png), 'cancelled');
});

test('reports an unavailable native file target separately from a rejected share', async (t) => {
  let calls = 0;
  const nav = { share: () => { calls++; }, canShare: () => false };
  replaceGlobal(t, 'File', BrowserFile);
  replaceGlobal(t, 'navigator', nav);
  assert.equal(canShareImage(png), false);
  assert.equal(await shareImage(png), 'unavailable');
  assert.equal(calls, 0);
  nav.canShare = () => { throw new TypeError('File capability unavailable'); };
  assert.equal(await shareImage(png), 'unavailable');
  nav.canShare = () => true;
  nav.share = async () => { throw new DOMException('Denied', 'NotAllowedError'); };
  assert.equal(await shareImage(png), 'failed');
  delete nav.share;
  assert.equal(await shareImage(png), 'unavailable');
});

test('copied result text includes the supplied play link and clipboard denial is returned', async (t) => {
  const caption = 'Neat-Cable · First Boot · 00:01.2\n' + publicUrl;
  const writes = [];
  const nav = { clipboard: { writeText: async (text) => { writes.push(text); } } };
  replaceGlobal(t, 'navigator', nav);
  assert.equal(await copyResultText(caption), true);
  assert.deepEqual(writes, [caption]);
  nav.clipboard.writeText = async () => { throw new DOMException('Denied', 'NotAllowedError'); };
  assert.equal(await copyResultText(caption), false);
  delete nav.clipboard;
  assert.equal(await copyResultText(caption), false);
});

test('dispatches a PNG download with the given filename and revokes its object URL', (t) => {
  const dispatched = [];
  const link = {
    download: '',
    click() { dispatched.push('click'); },
    remove() { dispatched.push('remove'); },
  };
  const body = { appendChild(child) { assert.equal(child, link); dispatched.push('append'); } };
  replaceGlobal(t, 'document', { body, createElement: () => link });
  const url = 'blob:https://example.com/123';
  replaceProperty(t, URL, 'createObjectURL', (blob) => { assert.equal(blob, png); return url; });
  replaceProperty(t, URL, 'revokeObjectURL', (value) => { assert.equal(value, url); dispatched.push('revoke'); });
  let revoke;
  replaceGlobal(t, 'setTimeout', (callback) => { revoke = callback; });

  assert.equal(downloadBlob(png, 'neat-cable-first-boot.png'), true);
  assert.equal(link.href, url);
  assert.equal(link.download, 'neat-cable-first-boot.png');
  assert.deepEqual(dispatched, ['append', 'click', 'remove']);
  revoke();
  assert.deepEqual(dispatched, ['append', 'click', 'remove', 'revoke']);
});
