import { soundBus } from './sfx.js';

// Two original two-bar patches. Each lead switches a real, independently
// gated voice on the same sixteenth-note clock. No files or network requests.
const patterns = [
  {
    bpm: 108, root: 38,
    beat: [0, 6, 10, 16, 19, 24, 30],
    bass: { 0: 0, 3: 12, 7: 7, 10: 3, 14: 10, 16: 5, 19: 12, 24: 10, 26: 7, 29: 3 },
    keys: { 0: 24, 2: 31, 5: 34, 9: 27, 11: 31, 14: 26, 16: 29, 20: 36, 23: 31, 25: 34, 30: 26 },
    pad: [[12, 19, 22, 26], [17, 21, 24, 31]],
  },
  {
    bpm: 124, root: 33,
    beat: [0, 4, 7, 12, 16, 20, 24, 27],
    bass: { 0: 12, 2: 0, 6: 7, 8: 0, 11: 10, 15: 12, 16: 3, 19: 10, 22: 3, 25: 5, 28: 7 },
    keys: { 0: 31, 3: 39, 4: 38, 7: 34, 10: 31, 13: 26, 16: 27, 19: 34, 22: 38, 24: 41, 27: 38, 31: 29 },
    pad: [[12, 15, 22, 26], [15, 19, 26, 29]],
  },
];

const freq = midi => 440 * 2 ** ((midi - 69) / 12);

function voice(context, output, at, hz, duration, gain, type, attack = 0.007, glide = 0) {
  const osc = context.createOscillator();
  const env = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(hz, at);
  if (glide) osc.frequency.exponentialRampToValueAtTime(glide, at + 0.085);
  env.gain.setValueAtTime(0, at);
  env.gain.linearRampToValueAtTime(gain, at + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  osc.connect(env);
  env.connect(output);
  osc.start(at);
  osc.stop(at + duration + 0.01);
}

function playStep(ctx, channels, pattern, tick, at, unit, ending) {
  const note = (i, semis, length, gain, type = 'sine', attack) =>
    voice(ctx, channels[i], at, freq(pattern.root + semis), length * unit, gain, type, attack);
  // The rim, keys overtone and upper pad tones have their own gates.
  // With every lead connected the original loop and output level are intact.
  if (channels[0] && (ending || pattern.beat.includes(tick))) {
    voice(ctx, channels[0], at, 137, 0.34, 0.64, 'sine', 0.003, 47);
  }
  if (channels[5] && !ending && tick % 8 === 4) {
    voice(ctx, channels[5], at, 227, 0.096, 0.18, 'triangle', 0.002, 171);
    voice(ctx, channels[5], at + 0.01, 343, 0.055, 0.09, 'triangle');
  }
  if (channels[1] && (ending || pattern.bass[tick] != null)) {
    note(1, ending ? 0 : pattern.bass[tick], ending ? 6 : 3.3, 0.36, 'triangle');
  }
  if (ending || pattern.keys[tick] != null) {
    const key = ending ? 36 : pattern.keys[tick];
    if (channels[2]) note(2, key, ending ? 6 : 3.25, 0.17);
    if (channels[6]) note(6, key + 12, 1.7, 0.04, 'triangle');
  }
  if (ending || tick % 8 === 0) {
    for (const [index, semis] of pattern.pad[ending ? 0 : tick >> 4].entries()) {
      const part = index < 2 ? 3 : 7;
      if (channels[part]) note(part, semis, ending ? 6 : 12, 0.075, 'sine', 0.09);
    }
  }
  if (channels[4] && !ending && (tick % 4 === 2 || tick % 8 === 7)) {
    for (const hz of [4140, 5830, 7247]) voice(ctx, channels[4], at, hz, 0.055, 0.035, 'sine', 0.002);
  }
}

// Wall timers only fill a short audio queue. The Web Audio clock schedules
// notes so a slow animation frame does not change the rhythm.
export function createPatchSynth(spec, openBus = soundBus) {
  const pattern = patterns[spec.number - 1];
  const unit = 15 / pattern.bpm;
  let context = null, output = null, timer = null;
  let channels = [], start = 0, next = 0, last = Infinity;
  const fade = node => node.gain.setTargetAtTime(0, context.currentTime, 0.012);

  function stop() {
    clearInterval(timer);
    timer = null;
    if (output) {
      const old = output;
      fade(old);
      setTimeout(() => old.disconnect(), 95);
    }
    channels = [];
    output = context = null;
  }

  function pump() {
    const now = context.currentTime;
    // Drop missed notes after a suspension rather than stacking them.
    next = Math.max(next, Math.ceil((now - start - 0.015) / unit));
    while (next <= last && start + next * unit < now + 0.105) {
      const at = Math.max(now, start + next * unit);
      playStep(context, channels, pattern, next % 32, at, unit, next === last);
      next++;
    }
    if (next > last) {
      clearInterval(timer);
      timer = null;
    }
  }

  function sync(signals, complete) {
    if (!signals.some(Boolean)) { stop(); return 0; }
    const bus = openBus();
    if (!bus) { stop(); return 0; }
    if (!context) {
      context = bus.context;
      output = context.createGain();
      output.connect(bus.output);
      start = context.currentTime + 0.03;
      next = 0;
      last = Infinity;
      timer = setInterval(pump, 36);
    }
    signals.forEach((on, i) => {
      if (on && !channels[i]) {
        channels[i] = context.createGain();
        channels[i].connect(output);
      } else if (!on && channels[i]) {
        const old = channels[i];
        fade(old);
        setTimeout(() => old.disconnect(), 95);
        channels[i] = null;
      }
    });
    if (complete && last === Infinity) {
      // Keep time with the player's loop, then resolve on a downbeat.
      last = Math.ceil((next + 16) / 4) * 4;
    }
    pump();
    return complete ? Math.ceil((start + last * unit + 0.8 - context.currentTime) * 1000) : 0;
  }
  function step() {
    return context ? Math.max(0, Math.floor((context.currentTime - start) / unit)) % 16 : 0;
  }
  return { sync, stop, step };
}
