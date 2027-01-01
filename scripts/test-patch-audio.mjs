import assert from 'node:assert/strict';
import test from 'node:test';
import { PATCH_BOARDS } from '../src/config/workshops.js';
import { createPatchSynth } from '../src/audio/patchSynth.js';

// Keep time in the test. No audio device, sleeping or browser autoplay
// permission is needed to inspect scheduled voices and disconnections.
function mockAudio(t) {
  const starts = [], muted = new Set(), disconnected = new Set();
  let channelId = 0, task = null;
  t.mock.method(globalThis, 'setInterval', fn => { task = fn; return fn; });
  t.mock.method(globalThis, 'clearInterval', fn => { if (task === fn) task = null; });
  t.mock.method(globalThis, 'setTimeout', fn => fn());
  const param = {
    setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {},
  };
  const context = {
    currentTime: 0,
    createGain() {
      const id = channelId++;
      return {
        id, connect(output) { this.output = output; },
        disconnect() { disconnected.add(id); },
        gain: { ...param, setTargetAtTime(value) { if (value === 0) muted.add(id); } },
      };
    },
    createOscillator() {
      return {
        frequency: param,
        connect(env) { this.env = env; },
        start(at) {
          assert(at >= context.currentTime && at <= context.currentTime + 0.12);
          starts.push(this.env.output.id);
        },
        stop(at) { assert(Number.isFinite(at)); },
      };
    },
  };
  function advance(seconds) {
    const end = context.currentTime + seconds;
    while (context.currentTime < end) {
      context.currentTime += 0.036;
      task?.();
    }
  }
  return { bus: { context, output: {} }, starts, advance, muted, disconnected, playing: () => !!task };
}

for (const spec of PATCH_BOARDS.filter(s => s.workshop === 'synth')) {
  test(spec.code + ' gates each instrument, stops unplugged voices and resolves once', t => {
    const audio = mockAudio(t);
    const synth = createPatchSynth(spec, () => audio.bus);
    const live = spec.leads.map(() => false);
    assert.equal(synth.sync(live, false), 0);
    assert(!audio.playing());
    for (let i = 0; i < live.length; i++) {
      live[i] = true;
      synth.sync(live, false);
      audio.advance(2);
      assert.equal(new Set(audio.starts).size, i + 1);
      assert(synth.step() >= 0 && synth.step() < 16);
    }
    // Individual notes also have envelopes. Identify the output channels
    // by their first sound, not the gain node's allocation order.
    const channels = [...new Set(audio.starts)];
    const bass = channels[1];
    live[1] = false;
    synth.sync(live, false);
    assert(audio.muted.has(bass) && audio.disconnected.has(bass));
    audio.starts.length = 0;
    audio.advance(1.5);
    assert(audio.starts.length && !audio.starts.includes(bass));
    live[1] = true;
    const ending = synth.sync(live, true);
    assert(ending > 2000 && ending < 4000);
    audio.advance(ending / 1000);
    assert(!audio.playing());
    assert(audio.starts.some(id => !channels.includes(id)));
    synth.stop();
    assert(audio.muted.has(0) && audio.disconnected.has(0));
  });
}

test('muting, suspended playback, leaving early and missing Web Audio do not leave a loop', t => {
  const spec = PATCH_BOARDS.find(s => s.workshop === 'synth');
  const audio = mockAudio(t);
  let bus = audio.bus;
  const synth = createPatchSynth(spec, () => bus);
  const live = spec.leads.map(() => true);
  synth.sync(live, false);
  audio.starts.length = 0;
  bus.context.currentTime += 60;
  audio.advance(0.05);
  assert(audio.starts.length < 15, 'no burst of missed notes');
  bus = null;
  assert.equal(synth.sync(live, true), 0);
  assert(!audio.playing());
  bus = audio.bus;
  synth.sync(live, false);
  assert(audio.playing());
  synth.stop();
  synth.stop();
  assert(!audio.playing());
  assert.equal(synth.step(), 0);
});
