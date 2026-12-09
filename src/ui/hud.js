import { MODES } from '../game/modes.js';

/**
 * DOM HUD overlay (Technical Whitepaper §5.2): timer, tier/level/mode labels,
 * Reset/Menu buttons, monochrome toggle, seat progress. Kept out of the
 * canvas so the render loop never touches layout.
 */

/**
 * @param {HTMLElement} host
 * @param {{
 *   spec: import('../config/levels.js').LevelSpec,
 *   mode: 'cleaning'|'plugging'|'practice'|'view',
 *   stageLabel: string,
 *   onMenu: () => void,
 *   onReset: () => void,
 *   onToggleMono: () => void,
 * }} opts
 */
export function createHUD(host, { spec, mode, stageLabel, onMenu, onReset, onToggleMono }) {
  const hud = document.createElement('div');
  hud.className = 'hud';

  const menuBtn = mkBtn('MENU', onMenu);
  const resetBtn = mkBtn('RESET', onReset);

  const title = document.createElement('div');
  title.className = 'hud__title';
  const lvEl = document.createElement('div');
  lvEl.className = 'hud__level';
  lvEl.textContent = spec.title;
  const subEl = document.createElement('div');
  subEl.className = 'hud__sub';
  subEl.textContent = `${stageLabel} · ${MODES[mode].label}`;
  title.append(lvEl, subEl);

  const monoBtn = document.createElement('button');
  monoBtn.className = 'hud__badge hud__badge--mono';
  monoBtn.textContent = 'MONO';
  monoBtn.title = 'Toggle monochrome cables (high difficulty)';
  monoBtn.addEventListener('click', onToggleMono);

  const progress = document.createElement('span');
  progress.className = 'hud__progress';
  progress.setAttribute('role', 'status');
  progress.setAttribute('aria-atomic', 'true');
  const linkedCount = document.createElement('span');
  linkedCount.textContent = '0/0';
  const linkedLabel = document.createElement('span');
  linkedLabel.className = 'hud__progress-label';
  linkedLabel.textContent = ' LINKED';
  progress.append(linkedCount, linkedLabel);

  const timer = document.createElement('span');
  timer.className = 'hud__timer timer';
  if (MODES[mode].timed) {
    timer.textContent = '00:00.0';
  } else {
    timer.textContent = mode === 'view' ? 'VIEW' : mode === 'practice' ? 'PRACTICE' : 'UNTIMED';
    timer.style.color = 'var(--text-dim)';
    timer.style.fontSize = '12px';
    timer.style.letterSpacing = '0.12em';
  }

  hud.append(menuBtn, title, monoBtn, progress, timer, resetBtn);
  host.appendChild(hud);

  const hint = document.createElement('div');
  hint.className = 'hint-bar';
  const desktopHint = document.createElement('span');
  desktopHint.className = 'hint-bar__desktop';
  desktopHint.textContent = MODES[mode].playable
    ? 'Drag to connect, or select an end then a port · Scroll to zoom'
    : 'Drag to pan · Scroll to zoom';
  const touchHint = document.createElement('span');
  touchHint.className = 'hint-bar__touch';
  touchHint.textContent = MODES[mode].playable
    ? 'Drag to a port, or tap the end then the port · Pinch to zoom'
    : 'Drag to pan · Pinch to zoom';
  hint.append(desktopHint, touchHint);
  const lessonHint = document.createElement('span');
  lessonHint.className = 'hint-bar__lesson';
  lessonHint.setAttribute('aria-live', 'polite');
  lessonHint.hidden = true;
  hint.appendChild(lessonHint);
  host.appendChild(hint);

  return {
    el: hud,
    /** @param {string} text no-op on untimed runs */
    setTimer(text) {
      if (!MODES[mode].timed) return;
      if (timer.textContent !== text) timer.textContent = text;
    },
    /** @param {{seated: number, total: number}} ws */
    setProgress(ws) {
      const count = `${ws.seated}/${ws.total}`;
      if (linkedCount.textContent !== count) linkedCount.textContent = count;
    },
    setLesson(text) {
      if (lessonHint.textContent === text) return;
      lessonHint.hidden = false;
      lessonHint.textContent = text;
      hint.classList.add('hint-bar--lesson');
    },
    /** @param {boolean} on */
    setMono(on) {
      monoBtn.classList.toggle('hud__badge--on', on);
      monoBtn.setAttribute('aria-pressed', String(on));
    },
  };
}

function mkBtn(text, onClick) {
  const b = document.createElement('button');
  b.className = 'btn btn--ghost btn--small';
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}
