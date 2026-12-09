import { navigate } from '../router.js';
import { session, setMonochrome } from '../../game/store.js';
import { COURSE_LEVELS } from '../../config/levels.js';
import { MODES, SELECT_MODES } from '../../game/modes.js';
import { getBest, isClearedBucket, isCourseCleared } from '../../storage/progress.js';
import { formatMs } from '../../game/timer.js';
import { sfx } from '../../audio/sfx.js';
import { CABLE_COLORS, segControl } from '../segControl.js';

// UI selection survives back-navigation within the session
const ui = { mode: 'cleaning' };
const courseGroups = {
  desk: 'Desk setup',
  maker: 'Maker bench',
  rack: 'Server rack',
  research: 'Research lab',
};

/** @param {HTMLElement} root */
export function mount(root) {
  const screen = document.createElement('div');
  screen.className = 'screen';
  const inner = document.createElement('div');
  inner.className = 'screen__inner';
  screen.appendChild(inner);
  root.appendChild(screen);

  render(inner);
  return () => {};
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
  for (const [id, label] of Object.entries(courseGroups)) {
    const stages = COURSE_LEVELS.filter((spec) => (spec.courseGroup || 'desk') === id);
    if (stages.length) appendSection(inner, label, stages, monochrome);
  }
}

function appendSection(inner, title, levels, monochrome) {
  const section = document.createElement('section');
  section.className = 'lvsel__section';
  const heading = document.createElement('h3');
  heading.textContent = title;
  const grid = document.createElement('div');
  grid.className = 'level-grid';
  for (const level of levels) grid.appendChild(levelCard(level, monochrome));
  section.append(heading, grid);
  inner.appendChild(section);
}

function levelCard(spec, monochrome) {
  const card = document.createElement('button');
  card.className = 'level-card';
  const cleared = isCourseCleared(spec.id);
  if (cleared) card.classList.add('level-card--done');

  const idx = document.createElement('span');
  idx.className = 'level-card__idx';
  idx.textContent = `${String(spec.index).padStart(2, '0')}${cleared ? ' ✓' : ''}`;

  const title = document.createElement('span');
  title.className = 'level-card__title';
  title.textContent = spec.title;

  const meta = document.createElement('span');
  meta.className = 'level-card__meta';
  meta.textContent = `${spec.cableCount} CABLES`;

  card.append(idx, title, meta);

  // Show the best Cleaning time or the Plugging clear for the chosen palette.
  if (MODES[ui.mode].timed) {
    const best = getBest(spec.id, ui.mode, monochrome);
    if (best != null) {
      const b = document.createElement('span');
      b.className = 'level-card__best';
      b.textContent = `BEST ${formatMs(best)}`;
      card.appendChild(b);
    }
  } else if (ui.mode === 'plugging' && isClearedBucket(spec.id, ui.mode, monochrome)) {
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
