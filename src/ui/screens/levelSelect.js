import { navigate } from '../router.js';
import { session } from '../../game/store.js';
import { LEVELS, levelsForTier } from '../../config/levels.js';
import { TIER_ORDER, TIER_PARAMS, UNLOCK_THRESHOLD, previousTier } from '../../config/tiers.js';
import { MODES, SELECT_MODES } from '../../game/modes.js';
import { getBest, isCleared, isClearedBucket, isTierUnlocked, clearedCountInTier } from '../../storage/progress.js';
import { formatMs } from '../../game/timer.js';
import { sfx } from '../../audio/sfx.js';

/**
 * Level select: tier tabs + mode/palette toggles + stage grid with best
 * times, clear checks, and progressive tier locks (Whitepaper §4.2 step 2).
 */

// UI selection survives back-navigation within the session
const ui = { tier: 'easy', mode: 'cleaning', mono: false };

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
  inner.innerHTML = '';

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

  // tier tabs — View mode spectates everything, locks don't apply
  const viewMode = ui.mode === 'view';
  const tabs = document.createElement('div');
  tabs.className = 'tier-tabs';
  for (const tier of TIER_ORDER) {
    const unlocked = viewMode || isTierUnlocked(tier);
    const b = document.createElement('button');
    b.textContent = TIER_PARAMS[tier].label;
    b.classList.toggle('on', ui.tier === tier);
    b.classList.toggle('locked', !unlocked);
    b.addEventListener('click', () => {
      sfx('ui');
      ui.tier = tier;
      render(inner);
    });
    tabs.appendChild(b);
  }
  inner.appendChild(tabs);

  // mode hint
  const hint = document.createElement('p');
  hint.className = 'tier-label';
  hint.style.marginBottom = '14px';
  hint.textContent = MODES[ui.mode].hint;
  inner.appendChild(hint);

  // lock note or grid (View mode never locks)
  if (!viewMode && !isTierUnlocked(ui.tier)) {
    const prev = previousTier(ui.tier);
    const note = document.createElement('p');
    note.className = 'lock-note';
    note.textContent = `Locked — clear ${UNLOCK_THRESHOLD} ${TIER_PARAMS[prev].label} levels to unlock (${clearedCountInTier(prev)}/${UNLOCK_THRESHOLD}). You can still spectate it in VIEW.`;
    inner.appendChild(note);
    return;
  }

  const grid = document.createElement('div');
  grid.className = 'level-grid';
  for (const spec of levelsForTier(ui.tier)) {
    grid.appendChild(levelCard(spec));
  }
  inner.appendChild(grid);
}

function levelCard(spec) {
  const card = document.createElement('button');
  card.className = 'level-card';
  const cleared = isCleared(spec.id);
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

  // Cleaning shows a best time; Plugging shows a cleared stamp; View shows neither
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
    navigate('play', { levelId: spec.id, mode: ui.mode });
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
