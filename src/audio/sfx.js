/**
 * Synthesized Web Audio SFX with no audio assets.
 * (Technical Whitepaper §6 audio/, Design Whitepaper §5.4 sound column).
 * The context is created lazily on the first user gesture.
 */

let ctx = null;
let master = null;
let enabled = true;

export function setSoundEnabled(v) {
  enabled = !!v;
  if (master) master.gain.setTargetAtTime(enabled ? 0.32 : 0, ctx.currentTime, 0.012);
}

function ensureCtx() {
  if (!enabled) return null;
  if (!ctx) {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); } catch { return null; }
    master = ctx.createGain();
    master.gain.value = 0.32;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

// Share the gesture-unlocked context, output level and mute control with the
// workshop sequencer. It never creates a second AudioContext.
export function soundBus() {
  const context = ensureCtx();
  return context ? { context, output: master } : null;
}

function tone({ freq = 440, freqEnd = 0, dur = 0.08, type = 'sine', gain = 0.25, when = 0 }) {
  const t0 = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.03);
}

function noise({ dur = 0.05, gain = 0.4, freq = 1500, q = 1.2, when = 0 }) {
  const t0 = ctx.currentTime + when;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = freq;
  bp.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(bp);
  bp.connect(g);
  g.connect(master);
  src.start(t0);
}

/**
 * @param {'pick'|'click'|'reject'|'dull'|'pop'|'online'|'startup'|'chime'|'ui'} name
 */
export function sfx(name) {
  if (!ensureCtx()) return;
  switch (name) {
    case 'pick': // connector lifted
      tone({ freq: 640, dur: 0.03, type: 'triangle', gain: 0.16 });
      break;
    case 'click': // correct seat: latch snap
      noise({ dur: 0.022, gain: 0.5, freq: 2900, q: 1.6 });
      tone({ freq: 1500, freqEnd: 850, dur: 0.055, type: 'square', gain: 0.14 });
      break;
    case 'reject': // wrong port buzz
      tone({ freq: 185, freqEnd: 120, dur: 0.16, type: 'sawtooth', gain: 0.26 });
      tone({ freq: 92, dur: 0.16, type: 'square', gain: 0.16, when: 0.02 });
      break;
    case 'dull': // type mismatch thud
      noise({ dur: 0.06, gain: 0.4, freq: 260, q: 0.8 });
      break;
    case 'pop': // ejected from the socket
      tone({ freq: 420, freqEnd: 88, dur: 0.09, type: 'sine', gain: 0.3 });
      break;
    case 'online': // equipment ready, after the latch
      tone({ freq: 988, dur: 0.12, gain: 0.09, when: 0.05 });
      tone({ freq: 1319, dur: 0.15, gain: 0.08, when: 0.12 });
      break;
    case 'startup': // final lab self-test
      [494, 740, 988].forEach((freq, i) => tone({ freq, dur: 0.16, gain: 0.13, when: 0.05 + i * 0.13 }));
      tone({ freq: 247, freqEnd: 494, dur: 0.62, type: 'triangle', gain: 0.11 });
      tone({ freq: 1480, dur: 0.42, gain: 0.13, when: 0.47 });
      break;
    case 'chime': { // win
      const notes = [659, 880, 988, 1319];
      notes.forEach((f, i) => tone({ freq: f, dur: 0.3, type: 'sine', gain: 0.18, when: i * 0.095 }));
      tone({ freq: 330, dur: 0.5, type: 'triangle', gain: 0.1, when: 0.1 });
      break;
    }
    case 'ui':
      tone({ freq: 520, dur: 0.025, type: 'triangle', gain: 0.12 });
      break;
  }
}
