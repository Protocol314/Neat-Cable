import { navigate } from '../router.js';
import { session, setMonochrome } from '../../game/store.js';
import { COURSE_LEVELS } from '../../config/levels.js';
import { MODES, SELECT_MODES, TRAY_CHALLENGE } from '../../game/modes.js';
import { courseProgress, hasBonus, hasPerfect } from '../../storage/progress.js';
import { formatResult } from '../../game/timer.js';
import { sfx } from '../../audio/sfx.js';
import { CABLE_COLORS, segControl } from '../segControl.js';

// UI selection survives back-navigation within the session
const ui = { mode: 'cleaning', scrollTop: 0 };
const courseGroups = {
  desk: 'Desk setup',
  maker: 'Maker bench',
  rack: 'Server rack',
  research: 'Research lab',
};

/** @param {HTMLElement} root */
export function mount(root, { focusLevel } = {}) {
  const screen = document.createElement('div');
  screen.className = 'screen';
  const inner = document.createElement('div');
  inner.className = 'screen__inner';
  screen.appendChild(inner);
  root.appendChild(screen);

  render(inner);
  if (focusLevel) {
    const card = [...inner.querySelectorAll('[data-level]')].find((item) => item.dataset.level === focusLevel);
    screen.scrollTop = ui.scrollTop;
    card?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: 'nearest' });
  }
  return () => { ui.scrollTop = screen.scrollTop; };
}

function render(inner) {
  inner.replaceChildren();
  const monochrome = session.get().monochrome;

  // top row: back + heading + toggles
  const top = document.createElement('div');
  top.className = 'lvsel__top';

  const left = document.createElement('div');
  left.style.display = 'flex';
  left.style.alignItems = 'center';
  left.style.gap = '14px';
  const back = btn('← MENU', 'btn btn--ghost btn--small', () => { sfx('ui'); navigate('menu'); });
  const heading = document.createElement('h2');
  heading.className = 'lvsel__heading';
  heading.textContent = 'SELECT LEVEL';
  left.append(back, heading);

  const modes = document.createElement('div');
  modes.className = 'lvsel__modes';
  modes.append(
    segControl('Game Mode', SELECT_MODES.map((m) => ({ id: m, label: MODES[m].label.toUpperCase() })), ui.mode, (m) => {
      ui.mode = m;
      render(inner);
    }),
    segControl(
      'Cable Color', CABLE_COLORS,
      monochrome ? 'mono' : 'color',
      (v) => {
        setMonochrome(v === 'mono');
        render(inner);
      },
    ),
  );
  top.append(left, modes);
  inner.appendChild(top);

  const hint = document.createElement('p');
  hint.className = 'tier-label lvsel__hint';
  hint.textContent = MODES[ui.mode].hint;
  inner.appendChild(hint);
  if (ui.mode !== 'view') {
    const goal = document.createElement('p');
    goal.className = 'lvsel__goal';
    goal.textContent = '★ PERFECT NEAT · Clear in MONO with no mistakes and the fewest moves. Optional on every stage.';
    inner.append(goal);
  }
  const bonus = btn('', 'tray-entry', () => {
    sfx('ui');
    navigate('routing');
  });
  bonus.dataset.level = TRAY_CHALLENGE.id;
  const badge = document.createElement('span');
  badge.textContent = 'BONUS';
  const completion = document.createElement('span');
  const routed = hasBonus(TRAY_CHALLENGE.id, monochrome);
  const perfect = monochrome && hasPerfect(TRAY_CHALLENGE.id, 'routing');
  completion.textContent = perfect ? '★ PERFECT' : routed ? '✓ ROUTED' : '4 CLIPS ›';
  bonus.classList.toggle('tray-entry--done', routed);
  bonus.append(badge, TRAY_CHALLENGE.title, completion);
  inner.append(bonus);
  const progress = courseProgress();
  for (const [id, label] of Object.entries(courseGroups)) {
    const stages = COURSE_LEVELS.filter((spec) => (spec.courseGroup || 'desk') === id);
    if (stages.length) appendSection(inner, label, stages, monochrome, progress);
  }
}

function appendSection(inner, title, levels, monochrome, progress) {
  const section = document.createElement('section');
  section.className = 'lvsel__section';
  const heading = document.createElement('h3');
  heading.textContent = title;
  const grid = document.createElement('div');
  grid.className = 'level-grid';
  for (const level of levels) grid.appendChild(levelCard(level, monochrome, progress));
  section.append(heading, grid);
  inner.appendChild(section);
}

function levelCard(spec, monochrome, progress) {
  const card = document.createElement('button');
  card.className = 'level-card';
  card.dataset.level = spec.id;
  const cleared = progress.isCourseCleared(spec.id);
  if (cleared) card.classList.add('level-card--done');

  const idx = document.createElement('span');
  idx.className = 'level-card__idx';
  idx.textContent = `${String(spec.index).padStart(2, '0')}${cleared ? ' ✓' : ''}`;
  if (monochrome && hasPerfect(spec.id, ui.mode)) {
    idx.classList.add('level-card__idx--perfect');
    idx.textContent += ' ★ PERFECT';
  }

  const title = document.createElement('span');
  title.className = 'level-card__title';
  title.textContent = spec.title;

  const meta = document.createElement('span');
  meta.className = 'level-card__meta';
  meta.textContent = spec.cableCount + (spec.cableCount === 1 ? ' CABLE' : ' CABLES');
  if (ui.mode === 'cleaning' && spec.chains) {
    meta.textContent += hasBonus(spec.id, monochrome) ? ' · ✓ CHAIN' : ' · CHAIN';
  }
  if (ui.mode === 'cleaning' && spec.outage) meta.textContent += ' · SPARE';

  card.append(idx, title, meta);

  // Show the best Cleaning time or the Plugging clear for the chosen palette.
  if (MODES[ui.mode].timed) {
    const best = progress.getBest(spec.id, ui.mode, monochrome);
    if (best != null) {
      const b = document.createElement('span');
      b.className = 'level-card__best';
      b.textContent = `BEST ${formatResult(best)}`;
      card.appendChild(b);
    }
  } else if (ui.mode === 'plugging' && progress.isClearedBucket(spec.id, ui.mode, monochrome)) {
    const b = document.createElement('span');
    b.className = 'level-card__best';
    b.textContent = 'CLEARED';
    card.appendChild(b);
  }

  card.addEventListener('click', () => {
    sfx('ui');
    navigate('play', { levelId: spec.id, mode: ui.mode, returnTo: 'levelSelect' });
  });
  return card;
}

function btn(text, cls, onClick) {
  const b = document.createElement('button');
  b.className = cls;
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}
