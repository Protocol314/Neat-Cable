import { navigate } from '../router.js';
import { session } from '../../game/store.js';
import { TRAY_CHALLENGE } from '../../game/modes.js';
import { startRun } from '../../game/runs.js';
import { resultMeta } from '../resultMeta.js';
import { PATCH_BOARDS } from '../../config/workshops.js';
import { COURSE_LEVELS } from '../../config/levels.js';
import { formatResult, formatSeconds } from '../../game/timer.js';
import { canvasToBlob } from '../../share/capture.js';
import { challengeUrl, targetDelta } from '../../share/challengeLink.js';
import { canShareImage, copyResultText, downloadBlob, getPlayUrl, shareImage } from '../../share/share.js';
import { sfx } from '../../audio/sfx.js';

/**
 * Result screen: NEAT! headline, times, record/mono badges, the composed
 * share card, and the share/save/copy/retry/next actions
 * (Technical Whitepaper §4.6 strings).
 */

/**
 * @param {HTMLElement} root
 * @param {{returnTo?: 'menu' | 'levelSelect'}} [params]
 */
export function mount(root, { returnTo } = {}) {
  const r = session.get().lastResult;
  const courseIndex = COURSE_LEVELS.findIndex(({ id }) => id === r?.spec?.id);
  const routing = r?.mode === 'routing' && r.spec?.id === TRAY_CHALLENGE.id;
  const day = r?.spec?.dailyDate;
  const patchIndex = r?.mode === 'patch' ? PATCH_BOARDS.indexOf(r.spec) : -1;
  const workshop = patchIndex >= 0;
  if (courseIndex < 0 && !routing && !day && !workshop) {
    navigate('menu');
    return () => {};
  }
  const { spec, mode, run, runScore, precision, persistent, challenge, streak } = r;
  const { score, title, scope, caption, shareText } = resultMeta(r);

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
  sub.textContent = [scope, title, caption].join(' · ');
  screen.appendChild(sub);

  if (run && !runScore) {
    const line = document.createElement('p');
    line.className = 'result__run';
    line.textContent = run.course.title + ' ' + run.splits.length + '/' + run.course.levels.length
      + (run.splits.length > 1 ? ' · TOTAL ' + formatResult(run.totalMs) : '');
    screen.append(line);
  }
  if (score) {
    showTime(screen, score);
    if (r.mixed) {
      const note = document.createElement('p');
      note.className = 'result__note';
      note.textContent = 'Stage cleared. Keep one cable color setting throughout to set a best time.';
      screen.append(note);
    }
  } else {
    const done = document.createElement('div');
    done.className = 'result__record';
    done.textContent = routing ? 'ALL CLIPS LOCKED' : mode === 'practice' ? 'PRACTICE COMPLETE' : 'ALL LINKED · UNTIMED RUN';
    screen.appendChild(done);
  }

  if (day) {
    const line = document.createElement('p');
    line.className = 'result__run';
    line.textContent = streak == null ? 'Replay · Daily records unchanged' : streak + ' DAY STREAK';
    screen.append(line);
  }
  const delta = targetDelta(r);
  if (delta != null) {
    const line = document.createElement('p');
    line.className = 'result__run';
    const outcome = delta === 0 ? 'MATCHED' : delta < 0 ? 'BEAT BY ' + formatSeconds(-delta) : '+' + formatSeconds(delta);
    line.textContent = 'TARGET ' + formatResult(challenge.targetMs) + ' · ' + outcome;
    screen.append(line);
  }
  if (runScore) showSplits(screen, run);
  else if (precision) showPrecision(screen, precision);

  if (persistent === false) {
    const note = document.createElement('p');
    note.className = 'result__note';
    note.textContent = 'Progress could only be kept in this tab.';
    screen.appendChild(note);
  }

  const buttons = document.createElement('div');
  buttons.className = 'result__buttons';

  if (run && !runScore) {
    buttons.append(
      btn('Continue →', 'btn btn--primary', () => { sfx('ui'); navigate('play', { run, challenge }); }),
      btn('End run', 'btn btn--ghost', () => {
        if (!window.confirm('End ' + run.course.title + '? Only completed stage records will be kept.')) return;
        sfx('ui');
        navigate('runs', { focusRun: run.course.id });
      }),
    );
  } else {
    buttons.append(btn(run ? 'Retry run' : 'Retry', 'btn', () => {
      sfx('ui');
      if (run) navigate('play', { run: startRun(run.course, run.mono), challenge });
      else if (workshop) navigate('patch', { id: spec.id, mono: r.mono, challenge });
      else if (routing) navigate('routing', { challenge });
      else navigate('play', { levelId: spec.id, mode, returnTo, challenge });
    }));

    const next = courseIndex >= 0 && COURSE_LEVELS[courseIndex + 1];
    if (workshop) {
      const following = PATCH_BOARDS[patchIndex + 1];
      if (following) {
        buttons.append(btn('Next →', 'btn btn--primary', () => {
          sfx('ui');
          navigate('patch', { id: following.id, mono: r.mono });
        }));
      }
      buttons.append(btn('Workshops', following ? 'btn btn--ghost' : 'btn btn--primary', () => {
        sfx('ui');
        navigate('workshops', { focusId: spec.id });
      }));
    } else if (day) {
      buttons.append(btn('Daily Challenge', 'btn btn--primary', () => { sfx('ui'); navigate('daily'); }));
    } else if (run) {
      buttons.append(btn('Time Attack', 'btn btn--primary', () => {
        sfx('ui');
        navigate('runs', { focusRun: run.course.id });
      }));
    } else if (next && (mode !== 'practice' || next.intro)) {
      buttons.append(btn('Next →', 'btn btn--primary', () => {
        sfx('ui');
        navigate('play', { levelId: next.id, mode, returnTo });
      }));
    } else if (mode !== 'practice') {
      buttons.append(btn('Choose a level', 'btn btn--primary', () => {
        sfx('ui');
        navigate('levelSelect', { focusLevel: spec.id });
      }));
    }
    if (!workshop) buttons.append(btn('Menu', 'btn btn--ghost', () => { sfx('ui'); navigate('menu'); }));
  }

  const link = challengeUrl(r);
  const playUrl = link || getPlayUrl();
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
    const id = runScore ? run.course.id + '-run' : spec.id;
    say(downloadBlob(blob, `neat-cable-${id}.png`) ? 'Download started.' : 'PNG download unavailable.');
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
  async function copy(text, message) {
    const copied = await copyResultText(text);
    if (disposed) return;
    manual.hidden = copied;
    say(copied ? message : 'Select and copy the text below.');
    if (!copied) {
      manual.value = text;
      manual.focus();
      manual.select();
    }
  }
  const copyButton = btn('Copy Result & Link', 'btn', () => copy(resultText, 'Result and link copied.'));
  exportButtons.append(copyButton);
  if (link) {
    const invite = btn('Copy Challenge Link', 'btn', () => copy(link, 'Challenge link copied.'));
    invite.title = 'Invite someone to play this puzzle with the same settings';
    exportButtons.append(invite);
  }
  // Keep the copy actions in place while image sharing support is detected.
  exportButtons.append(downloadButton, shareButton);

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
      img.alt = 'Before and after · ' + shareText;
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

function showTime(screen, score, includeTime = true) {
  if (includeTime) {
    const time = document.createElement('strong');
    time.className = 'result__time timer';
    time.textContent = formatResult(score.timeMs);
    screen.append(time);
  }
  if (score.previous != null) {
    const row = document.createElement('div');
    row.className = 'result__delta';
    const reference = document.createElement('span');
    reference.textContent = (score.improvementMs ? 'PREVIOUS ' : 'BEST ') + formatResult(score.previous);
    const delta = document.createElement('span');
    delta.textContent = score.improvementMs ? 'IMPROVED ' + formatSeconds(score.improvementMs)
      : '+' + formatSeconds(score.behindMs);
    if (score.improvementMs) delta.className = 'earned';
    row.append(reference, delta);
    screen.append(row);
  }
  if (!score.behindMs) {
    const record = document.createElement('p');
    record.className = 'result__record';
    record.textContent = (score.improvementMs ? '★ ' : '') + score.label;
    screen.append(record);
  }
}

function showPrecision(screen, precision) {
  const box = document.createElement('section');
  box.className = 'precision';
  const heading = document.createElement('h2');
  const earned = precision.checks.filter(check => check.ok).length;
  const status = precision.perfect ? '★ PERFECT NEAT' : `PERFECT NEAT · ${earned}/${precision.checks.length}`;
  heading.textContent = status;
  if (precision.perfect) heading.className = 'earned';
  box.append(heading);
  for (const check of precision.checks) {
    const item = document.createElement('span');
    if (check.ok) item.className = 'earned';
    item.textContent = (check.ok ? '✓ ' : '○ ') + check.label;
    if (check.detail) item.textContent += ' ' + check.detail;
    box.append(item);
  }
  for (const check of precision.checks) {
    if (check.ok || !check.hint) continue;
    const hint = document.createElement('p');
    hint.textContent = check.hint;
    box.append(hint);
  }
  screen.append(box);
}

function showSplits(screen, run) {
  const details = document.createElement('details');
  details.className = 'splits';
  const summary = document.createElement('summary');
  const perfect = run.splits.filter(split => split.precision.perfect).length;
  const allPerfect = perfect === run.splits.length;
  summary.textContent = 'Stage times · ' + perfect + '/' + run.splits.length
    + (allPerfect ? ' ★ PERFECT NEAT' : ' perfect');
  if (allPerfect) summary.className = 'earned';
  details.append(summary);
  for (const { spec, score, precision } of run.splits) {
    const row = document.createElement('details');
    const label = document.createElement('summary');
    const time = document.createElement('span');
    time.className = 'timer';
    time.textContent = formatResult(score.timeMs);
    label.append(time, String(spec.index).padStart(2, '0') + ' ' + spec.title + (precision.perfect ? ' ★' : ''));
    row.append(label);
    showTime(row, score, false);
    showPrecision(row, precision);
    details.append(row);
  }
  screen.append(details);
}

function btn(text, cls, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}
