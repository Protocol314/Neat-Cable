import { navigate } from '../router.js';
import { session, setMonochrome } from '../../game/store.js';
import { getSettings, updateSettings, resetAllProgress, isProgressPersistent } from '../../storage/progress.js';
import { setSoundEnabled, sfx } from '../../audio/sfx.js';
import { CABLE_COLORS, segControl } from '../segControl.js';

/**
 * Settings: cable color, sound, port labels, connector tags, and a guarded
 * progress reset. Preferences are persisted to localStorage.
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
    settingRow(
      'Cable Color', 'Show cables in color or monochrome.',
      segControl('Cable Color', CABLE_COLORS, session.get().monochrome ? 'mono' : 'color',
        (color) => setMonochrome(color === 'mono')),
    ),
    toggleRow(
      'Sound', 'Clicks, chimes and live synth patches.',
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
  const resetDescription = 'Erase clears, best times, Time Attack and workshop records, daily streaks and badges.';
  rd.textContent = resetDescription;
  resetText.append(rn, rd);
  const resetBtn = document.createElement('button');
  resetBtn.className = 'btn btn--danger btn--small';
  resetBtn.textContent = 'RESET';
  let armed = false;
  let resetTimer = 0;
  resetBtn.addEventListener('click', () => {
    if (!armed) {
      armed = true;
      resetBtn.textContent = 'CONFIRM?';
      resetTimer = setTimeout(() => { armed = false; resetBtn.textContent = 'RESET'; }, 2500);
      return;
    }
    resetAllProgress();
    clearTimeout(resetTimer);
    sfx('pop');
    armed = false;
    resetBtn.textContent = 'DONE';
    rd.textContent = isProgressPersistent() ? 'Progress cleared.' : 'Progress cleared for this tab only.';
    resetTimer = setTimeout(() => {
      resetBtn.textContent = 'RESET';
      rd.textContent = resetDescription;
    }, 1500);
  });
  resetRow.append(resetText, resetBtn);
  list.appendChild(resetRow);

  const storageNote = document.createElement('p');
  storageNote.className = 'result__note';
  storageNote.textContent = 'Progress and settings are stored in this browser. Sharing uses your device’s share sheet.';
  inner.append(backRow, heading, list, storageNote);
  return () => clearTimeout(resetTimer);
}

function settingRow(name, desc, control) {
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
  row.append(text, control);
  return row;
}

function toggleRow(name, desc, getVal, setVal) {
  const t = document.createElement('button');
  t.className = 'toggle';
  t.setAttribute('role', 'switch');
  t.setAttribute('aria-label', name);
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

  return settingRow(name, desc, t);
}
