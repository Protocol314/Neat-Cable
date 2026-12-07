import { navigate } from '../router.js';
import { session } from '../../game/store.js';
import { COURSE_LEVELS } from '../../config/levels.js';
import { MODES, SELECT_MODES } from '../../game/modes.js';
import { getBest, isClearedBucket, isCourseCleared } from '../../storage/progress.js';
import { formatMs } from '../../game/timer.js';
import { sfx } from '../../audio/sfx.js';

// UI selection survives back-navigation within the session
const ui = { mode: 'cleaning', mono: false };
const courseGroups = {
  desk: 'Desk setup',
  maker: 'Maker bench',
  rack: 'Server rack',
  research: 'Research lab',
};

/** @param {HTMLElement} root */
export function mount(root) {
  ui.mono = !!session.get().monochrome;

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
    segControl(SELECT_MODES.map((m) => ({ id: m, label: MODES[m].label.toUpperCase() })), ui.mode, (m) => {
      ui.mode = m;
      render(inner);
    }),
    segControl(
      [{ id: 'color', label: 'COLOR' }, { id: 'mono', label: 'MONO' }],
      ui.mono ? 'mono' : 'color',
      (v) => {
        ui.mono = v === 'mono';
        session.set({ monochrome: ui.mono });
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
    if (stages.length) appendSection(inner, label, stages);
  }
}

function appendSection(inner, title, levels) {
  const section = document.createElement('section');
  section.className = 'lvsel__section';
  const heading = document.createElement('h3');
  heading.textContent = title;
  const grid = document.createElement('div');
  grid.className = 'level-grid';
  for (const level of levels) grid.appendChild(levelCard(level));
  section.append(heading, grid);
  inner.appendChild(section);
}

function levelCard(spec) {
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
    const best = getBest(spec.id, ui.mode, ui.mono);
    if (best != null) {
      const b = document.createElement('span');
      b.className = 'level-card__best';
      b.textContent = `BEST ${formatMs(best)}`;
      card.appendChild(b);
    }
  } else if (ui.mode === 'plugging' && isClearedBucket(spec.id, ui.mode, ui.mono)) {
    const b = document.createElement('span');
    b.className = 'level-card__best';
    b.textContent = 'CLEARED';
    card.appendChild(b);
  }

  card.addEventListener('click', () => {
    sfx('ui');
    session.set({ monochrome: ui.mono });
    navigate('play', { levelId: spec.id, mode: ui.mode, returnTo: 'levelSelect' });
  });
  return card;
}

function segControl(options, active, onPick) {
  const seg = document.createElement('div');
  seg.className = 'seg';
  for (const o of options) {
    const b = document.createElement('button');
    b.textContent = o.label;
    b.classList.toggle('on', o.id === active);
    b.setAttribute('aria-pressed', String(o.id === active));
    b.addEventListener('click', () => {
      sfx('ui');
      onPick(o.id);
    });
    seg.appendChild(b);
  }
  return seg;
}

function btn(text, cls, onClick) {
  const b = document.createElement('button');
  b.className = cls;
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}
