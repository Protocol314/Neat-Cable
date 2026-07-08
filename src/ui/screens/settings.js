import { navigate } from '../router.js';
import { getSettings, updateSettings, resetAllProgress, totalCleared } from '../../storage/progress.js';
import { setSoundEnabled, sfx } from '../../audio/sfx.js';

/**
 * Settings: sound, port labels (color-assist per Whitepaper §7.3), connector
 * tags, and a guarded progress reset. All persisted to localStorage.
 */

/** @param {HTMLElement} root */
export function mount(root) {
  const screen = document.createElement('div');
  screen.className = 'screen';
  const inner = document.createElement('div');
  inner.className = 'screen__inner';
  inner.style.maxWidth = '560px';
  screen.appendChild(inner);
  root.appendChild(screen);

  const backRow = document.createElement('div');
  backRow.className = 'back-row';
  const back = document.createElement('button');
  back.className = 'btn btn--ghost btn--small';
  back.textContent = '← MENU';
  back.addEventListener('click', () => { sfx('ui'); navigate('menu'); });
  backRow.appendChild(back);

  const heading = document.createElement('h2');
  heading.className = 'lvsel__heading';
  heading.textContent = 'SETTINGS';

  const list = document.createElement('div');
  list.className = 'settings__list';

  list.append(
    toggleRow(
      'Sound', 'Synthesized clicks, pops and chimes.',
      () => getSettings().sound,
      (v) => { updateSettings({ sound: v }); setSoundEnabled(v); },
    ),
    toggleRow(
      'Port Labels', 'Print socket IDs on every device (color-vision assist).',
      () => getSettings().labels,
      (v) => updateSettings({ labels: v }),
    ),
    toggleRow(
      'Connector Tags', 'Show the destination label on each held connector.',
      () => getSettings().tags,
      (v) => updateSettings({ tags: v }),
    ),
  );

  // reset progress (two-step confirm)
  const resetRow = document.createElement('div');
  resetRow.className = 'setting-row';
  const resetText = document.createElement('div');
  resetText.className = 'setting-row__text';
  const rn = document.createElement('span');
  rn.className = 'setting-row__name';
  rn.textContent = 'Reset Progress';
  const rd = document.createElement('span');
  rd.className = 'setting-row__desc';
  rd.textContent = `Erase all best times and unlocks (${totalCleared()} cleared).`;
  resetText.append(rn, rd);
  const resetBtn = document.createElement('button');
  resetBtn.className = 'btn btn--danger btn--small';
  resetBtn.textContent = 'RESET';
  let armed = false;
  resetBtn.addEventListener('click', () => {
    if (!armed) {
      armed = true;
      resetBtn.textContent = 'CONFIRM?';
      setTimeout(() => { armed = false; resetBtn.textContent = 'RESET'; }, 2500);
      return;
    }
    resetAllProgress();
    sfx('pop');
    armed = false;
    resetBtn.textContent = 'DONE';
    rd.textContent = 'Erase all best times and unlocks (0 cleared).';
    setTimeout(() => { resetBtn.textContent = 'RESET'; }, 1500);
  });
  resetRow.append(resetText, resetBtn);
  list.appendChild(resetRow);

  inner.append(backRow, heading, list);
  return () => {};
}

function toggleRow(name, desc, getVal, setVal) {
  const row = document.createElement('div');
  row.className = 'setting-row';
  const text = document.createElement('div');
  text.className = 'setting-row__text';
  const n = document.createElement('span');
  n.className = 'setting-row__name';
  n.textContent = name;
  const d = document.createElement('span');
  d.className = 'setting-row__desc';
  d.textContent = desc;
  text.append(n, d);

  const t = document.createElement('button');
  t.className = 'toggle';
  t.setAttribute('role', 'switch');
  const sync = () => {
    const on = getVal();
    t.classList.toggle('on', on);
    t.setAttribute('aria-checked', String(on));
  };
  sync();
  t.addEventListener('click', () => {
    setVal(!getVal());
    sfx('ui');
    sync();
  });

  row.append(text, t);
  return row;
}
