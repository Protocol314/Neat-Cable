import { navigate } from '../router.js';
import { session } from '../../game/store.js';
import { MODES } from '../../game/modes.js';
import { startRun } from '../../game/runs.js';
import { formatResult } from '../../game/timer.js';
import { dailySpec, utcDay } from '../../gen/dailyChallenge.js';
import { dailyStreak, getBest, getRunBest, getDailyBest, patchBest } from '../../storage/progress.js';
import { parseChallenge } from '../../share/challengeLink.js';
import { captureScene, initialBoard } from '../../share/capture.js';
import { invalidateDeviceSprites } from '../../render/drawDevice.js';
import { createPatchBoard } from '../../game/patchBoard.js';
import { patchSnapshot } from '../../render/patchBay.js';
import { drawRouting } from '../../render/drawRouting.js';
import { createRoutingClips } from '../../engine/routingClips.js';
import { CABLE_COLORS, segControl } from '../segControl.js';
import { sfx } from '../../audio/sfx.js';
import '../../styles/challenge.css';

function element(tag, cls, text) {
  const el = document.createElement(tag);
  el.className = cls;
  if (text != null) el.textContent = text;
  return el;
}

function readout(label, value) {
  const block = element('div', 'challenge__meter');
  block.append(element('span', '', label), element('strong', 'timer', value));
  return block;
}

function renderPreview({ spec, mode, mono }) {
  if (mode === 'patch') return patchSnapshot(createPatchBoard(spec), mono);
  if (mode === 'routing') {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 544;
    drawRouting(canvas, createRoutingClips(), mono);
    return canvas;
  }
  invalidateDeviceSprites();
  return captureScene(initialBoard(spec, mode, mono), { monochrome: mono, size: { w: 900, h: 420 } });
}

function personalBest({ spec, course, mono, mode }) {
  if (mode === 'patch') return patchBest(spec, mono);
  if (course) return getRunBest(course, mono);
  if (spec.dailyDate) return getDailyBest(spec, mono);
  return getBest(spec.id, mode, mono);
}

export function mount(root, { hash } = {}) {
  const invited = hash != null;
  const today = utcDay();
  const challenge = invited ? parseChallenge(hash, today) : {
    spec: dailySpec(today), mode: 'cleaning', mono: session.get().monochrome,
  };
  const screen = element('div', 'screen challenge');
  const panel = element('section', 'challenge__panel');
  const menu = element('button', 'btn btn--ghost', 'Menu');
  menu.addEventListener('click', () => { sfx('ui'); navigate('menu'); });
  screen.append(panel);
  root.append(screen);
  if (!challenge?.spec) {
    panel.append(element('h1', 'lvsel__heading', 'CHALLENGE UNAVAILABLE'),
      element('p', 'challenge__hint', 'This link is invalid or uses a different puzzle layout.'), menu);
    menu.focus();
    return;
  }

  const { spec, course, mode, targetMs } = challenge;
  const day = spec.dailyDate;
  const archived = day && day !== today;
  const kicker = element('div', 'challenge__header');
  const reference = course ? 'COURSE ' + course.range : day ? day + ' UTC'
    : mode === 'patch' ? 'WORKSHOP ' + spec.code
    : mode === 'routing' ? 'BONUS' : 'COURSE ' + String(spec.index).padStart(2, '0');
  kicker.append(element('span', '', day ? 'DAILY CHALLENGE' : 'NEAT-CABLE'), element('span', '', reference));
  const title = element('h1', 'challenge__title', course ? course.title : spec.title);
  if (mode === 'patch') kicker.firstChild.textContent = spec.roomTitle.toUpperCase();
  const subtitle = element('p', 'challenge__subtitle');
  const preview = element('div', 'challenge__preview');
  preview.setAttribute('aria-hidden', 'true');
  const meters = element('div', 'challenge__meters');
  const hint = element('p', 'challenge__hint');
  const buttons = element('div', 'challenge__actions');
  const start = element('button', 'btn btn--primary', invited ? 'ACCEPT CHALLENGE' : 'PLAY DAILY');
  panel.append(kicker, title, subtitle, preview);
  if (!invited) {
    const control = segControl('Cable Color', CABLE_COLORS, challenge.mono ? 'mono' : 'color', value => {
      challenge.mono = value === 'mono';
      refresh();
    });
    panel.append(control);
  }
  buttons.append(start, menu);
  panel.append(meters, hint, buttons);

  function refresh() {
    const description = course ? course.levels.length + ' STAGES · TIME ATTACK'
      : spec.cableCount + (spec.cableCount === 1 ? ' CABLE' : ' CABLES') + ' · ' + MODES[mode].label.toUpperCase();
    subtitle.textContent = description + (invited ? challenge.mono ? ' · MONO' : ' · COLOR' : '');
    preview.replaceChildren(renderPreview(challenge));
    meters.replaceChildren();
    if (targetMs != null) meters.append(readout('Time to beat', formatResult(targetMs)));
    if (MODES[mode].timed) {
      const best = personalBest(challenge);
      meters.append(readout('Your best', best == null ? '--:--.---' : formatResult(best)));
    }
    if (day && !archived && !invited) {
      const streak = dailyStreak(today);
      meters.append(readout('Streak', streak + (streak === 1 ? ' DAY' : ' DAYS')));
    }
    hint.textContent = archived ? 'Daily replay. This puzzle won’t change today’s record or streak.'
      : invited ? (targetMs != null ? 'Can you beat my time?' : 'Try this puzzle with the same settings.')
      : 'A new puzzle at 00:00 UTC. Clear it in either palette to keep your streak.';
  }

  function refreshDay() {
    if (day && utcDay() !== today) {
      navigate(invited ? 'challenge' : 'daily', { hash });
      return true;
    }
    return false;
  }

  start.addEventListener('click', () => {
    if (refreshDay()) return;
    sfx('ui');
    if (mode === 'patch') navigate('patch', { challenge });
    else if (mode === 'routing') navigate('routing', { challenge });
    else if (course) navigate('play', { challenge, run: startRun(course, challenge.mono) });
    else navigate('play', { challenge });
  });
  refresh();
  start.focus({ preventScroll: true });
  if (!day) return;
  const midnight = Date.parse(today + 'T00:00:00Z') + 86400000;
  const timeout = setTimeout(refreshDay, Math.max(0, midnight - Date.now()) + 100);
  document.addEventListener('visibilitychange', refreshDay);
  return () => {
    clearTimeout(timeout);
    document.removeEventListener('visibilitychange', refreshDay);
  };
}
