import { navigate } from '../router.js';
import { session } from '../../game/store.js';
import { MODES } from '../../game/modes.js';
import { COURSE_LEVELS, nextLevel } from '../../config/levels.js';
import { isTierUnlocked } from '../../storage/progress.js';
import { formatMs } from '../../game/timer.js';
import { canvasToBlob } from '../../share/capture.js';
import { canShareImage, copyResultText, downloadBlob, getPlayUrl, shareImage } from '../../share/share.js';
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
  const { spec, mode, mono, timeMs, best, isRecord, persistent, courseNumber, catalog, stageLabel } = r;

  const screen = document.createElement('div');
  screen.className = 'screen result';
  root.appendChild(screen);

  const neat = document.createElement('h1');
  neat.className = 'result__neat';
  neat.tabIndex = -1;
  neat.textContent = 'NEAT!';
  screen.appendChild(neat);

  const sub = document.createElement('p');
  sub.className = 'tier-label';
  sub.textContent = `${stageLabel} · ${spec.title} · ${MODES[mode].label.toUpperCase()}`;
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
    done.textContent = mode === 'practice' ? 'PRACTICE COMPLETE' : 'ALL LINKED — UNTIMED RUN';
    screen.appendChild(done);
  }

  if (persistent === false) {
    const note = document.createElement('p');
    note.className = 'result__note';
    note.textContent = 'Progress could only be kept in this tab.';
    screen.appendChild(note);
  }

  const buttons = document.createElement('div');
  buttons.className = 'result__buttons';

  buttons.append(
    // Retry keeps the CURRENT session palette — same behavior as Next
    btn('Retry', 'btn', () => {
      sfx('ui');
      navigate('play', { levelId: spec.id, mode, course: !!courseNumber, catalog });
    }),
  );

  const next = courseNumber ? COURSE_LEVELS[courseNumber] : nextLevel(spec.id);
  const canAdvance = next && (courseNumber ? mode !== 'practice' || next.intro : isTierUnlocked(next.tier));
  if (canAdvance) {
    buttons.append(
      btn('Next →', 'btn btn--primary', () => {
        sfx('ui');
        navigate('play', { levelId: next.id, mode, course: !!courseNumber, catalog });
      }),
    );
  } else if (courseNumber && mode !== 'practice') {
    buttons.append(btn('Choose a level', 'btn btn--primary', () => {
      sfx('ui');
      navigate('levelSelect', { catalog: 'course' });
    }));
  }

  buttons.append(btn('Menu', 'btn btn--ghost', () => {
    sfx('ui');
    if (courseNumber) navigate('menu');
    else navigate('levelSelect', { catalog });
  }));

  const shareText = `Neat-Cable — ${spec.title} (${stageLabel}) · ${MODES[mode].label}${timeMs != null ? ` · ${formatMs(timeMs)}` : ''}${mono ? ' · MONOCHROME' : ''}`;
  const playUrl = getPlayUrl();
  const resultText = shareText + '\n' + playUrl;
  const exportButtons = document.createElement('div');
  exportButtons.className = 'result__buttons result__exports';
  const toast = document.createElement('div');
  toast.className = 'result__toast';
  toast.setAttribute('role', 'status');
  const say = (msg) => { toast.textContent = msg; };
  const manual = document.createElement('textarea');
  manual.className = 'result__copy-text';
  manual.setAttribute('aria-label', 'Result and play link');
  manual.readOnly = true;
  manual.rows = 3;
  manual.value = resultText;
  manual.hidden = true;

  let blob = null, cardUrl = null, disposed = false;
  const downloadButton = btn('Save PNG', 'btn', () => {
    say(downloadBlob(blob, `neat-cable-${spec.id}.png`) ? 'Download started.' : 'PNG download unavailable.');
  });
  downloadButton.disabled = true;
  const shareButton = btn('Share Image', 'btn', async () => {
    shareButton.disabled = true;
    const status = await shareImage(blob, { title: 'Neat-Cable', text: shareText, url: playUrl });
    if (disposed) return;
    shareButton.disabled = false;
    say(status === 'shared' ? 'Share opened.'
      : status === 'cancelled' ? 'Share not completed.'
      : 'Image sharing is unavailable. Save the PNG or copy the result.');
  });
  shareButton.hidden = true;
  const copyButton = btn('Copy Result & Link', 'btn', async () => {
    const copied = await copyResultText(resultText);
    if (disposed) return;
    manual.hidden = copied;
    say(copied ? 'Result and play link copied.' : 'Select and copy the result below.');
    if (!copied) {
      manual.focus();
      manual.select();
    }
  });
  exportButtons.append(downloadButton, shareButton, copyButton);

  const preview = document.createElement('div');
  preview.className = 'result__preview';
  const cardMessage = document.createElement('p');
  cardMessage.className = 'result__note';
  cardMessage.setAttribute('role', 'status');
  cardMessage.textContent = 'Preparing result card…';
  preview.appendChild(cardMessage);
  screen.append(buttons, exportButtons, toast, manual, preview);
  neat.focus({ preventScroll: true });

  async function prepareCard() {
    try {
      const card = await r.renderCard();
      if (disposed) return;
      const png = await canvasToBlob(card);
      if (disposed) return;
      const img = document.createElement('img');
      img.className = 'result__card';
      img.alt = spec.title + ' completed, Neat-Cable result card';
      cardUrl = URL.createObjectURL(png);
      img.src = cardUrl;
      img.width = card.width;
      img.height = card.height;
      blob = png;
      preview.replaceChildren(img);
      downloadButton.disabled = false;
      shareButton.hidden = !canShareImage(blob);
    } catch (error) {
      if (disposed) return;
      cardMessage.textContent = 'PNG unavailable. You can still copy your result and its link.';
      console.error('result card failed', error);
    }
  }

  // Give the browser a paint with the time and navigation before drawing the PNG.
  let cardFrame = requestAnimationFrame(() => {
    cardFrame = requestAnimationFrame(prepareCard);
  });

  return () => {
    disposed = true;
    cancelAnimationFrame(cardFrame);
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
  b.type = 'button';
  b.className = cls;
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}
