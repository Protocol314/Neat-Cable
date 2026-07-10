import { navigate } from '../router.js';
import { session } from '../../game/store.js';
import { TIER_PARAMS } from '../../config/tiers.js';
import { MODES } from '../../game/modes.js';
import { nextLevel } from '../../config/levels.js';
import { isTierUnlocked } from '../../storage/progress.js';
import { formatMs } from '../../game/timer.js';
import { share, copyImage, downloadBlob } from '../../share/share.js';
import { sfx } from '../../audio/sfx.js';

/**
 * Result screen: NEAT! headline, times, record/mono badges, the composed
 * share card, and the share/save/copy/retry/next actions
 * (Technical Whitepaper §4.6 strings).
 */

/** @param {HTMLElement} root */
export function mount(root) {
  const r = session.get().lastResult;
  if (!r) {
    navigate('menu');
    return () => {};
  }
  const { spec, mode, mono, timeMs, best, isRecord, card, blob } = r;

  const screen = document.createElement('div');
  screen.className = 'screen result';
  root.appendChild(screen);

  const neat = document.createElement('h1');
  neat.className = 'result__neat';
  neat.textContent = 'NEAT!';
  screen.appendChild(neat);

  const sub = document.createElement('p');
  sub.className = 'tier-label';
  sub.textContent = `${TIER_PARAMS[spec.tier].label.toUpperCase()} ${String(spec.index).padStart(2, '0')} · ${spec.title} · ${MODES[mode].label.toUpperCase()}`;
  screen.appendChild(sub);

  if (mono) {
    const badge = document.createElement('span');
    badge.className = 'result__badge';
    badge.textContent = 'MONOCHROME MODE';
    screen.appendChild(badge);
  }

  if (timeMs != null) {
    const times = document.createElement('div');
    times.className = 'result__times';
    times.append(timeBlock('Time', formatMs(timeMs)));
    if (best != null) times.append(timeBlock('Best', formatMs(best)));
    screen.appendChild(times);
    if (isRecord) {
      const rec = document.createElement('div');
      rec.className = 'result__record';
      rec.textContent = '★ New Record!';
      screen.appendChild(rec);
    }
  } else {
    const done = document.createElement('div');
    done.className = 'result__record';
    done.textContent = 'ALL LINKED — UNTIMED RUN';
    screen.appendChild(done);
  }

  let cardUrl = null;
  if (card) {
    const img = document.createElement('img');
    img.className = 'result__card';
    img.alt = 'Neat-Cable result card';
    if (blob) {
      cardUrl = URL.createObjectURL(blob);
      img.src = cardUrl;
    } else {
      img.src = card.toDataURL('image/png');
    }
    screen.appendChild(img);
  }

  const toast = document.createElement('div');
  toast.className = 'result__toast';
  const say = (msg) => { toast.textContent = msg; };

  const buttons = document.createElement('div');
  buttons.className = 'result__buttons';

  const shareText = `Neat-Cable — ${spec.title} (${TIER_PARAMS[spec.tier].label} ${String(spec.index).padStart(2, '0')}) · ${MODES[mode].label}${timeMs != null ? ` · ${formatMs(timeMs)}` : ''}${mono ? ' · MONOCHROME' : ''}`;

  if (blob) {
    buttons.append(
      btn('Save Image', 'btn', () => {
        downloadBlob(blob, `neat-cable-${spec.id}.png`);
        say('Image saved.');
      }),
      btn('Share', 'btn btn--primary', async () => {
        const how = await share(blob, shareText);
        say(how === 'shared' ? 'Shared!' : how === 'copied' ? 'Image copied to clipboard.' : 'Image downloaded.');
      }),
      btn('Copy', 'btn', async () => {
        say((await copyImage(blob)) ? 'Image copied to clipboard.' : 'Copy not supported here — use Save Image.');
      }),
    );
  } else {
    // capture failed → text-only share fallback (Design Whitepaper §7.3)
    buttons.append(
      btn('Copy Result Text', 'btn', async () => {
        try {
          await navigator.clipboard.writeText(shareText);
          say('Result text copied.');
        } catch {
          say('Copy not supported in this browser.');
        }
      }),
    );
  }

  buttons.append(
    // Retry keeps the CURRENT session palette — same behavior as Next
    btn('Retry', 'btn', () => {
      sfx('ui');
      navigate('play', { levelId: spec.id, mode });
    }),
  );

  const next = nextLevel(spec.id);
  if (next && isTierUnlocked(next.tier)) {
    buttons.append(
      btn('Next →', 'btn btn--primary', () => {
        sfx('ui');
        navigate('play', { levelId: next.id, mode });
      }),
    );
  }

  buttons.append(btn('Menu', 'btn btn--ghost', () => { sfx('ui'); navigate('levelSelect'); }));

  screen.append(buttons, toast);

  return () => {
    if (cardUrl) URL.revokeObjectURL(cardUrl);
    // drop the ~5MB card canvas + blob once the screen is gone
    if (session.get().lastResult === r) session.set({ lastResult: null });
  };
}

function timeBlock(labelText, value) {
  const b = document.createElement('div');
  b.className = 'result__time-block';
  const l = document.createElement('span');
  l.className = 'result__time-label';
  l.textContent = labelText;
  const v = document.createElement('span');
  v.className = 'result__time-value timer';
  v.textContent = value;
  b.append(l, v);
  return b;
}

function btn(text, cls, onClick) {
  const b = document.createElement('button');
  b.className = cls;
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}
