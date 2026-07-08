import { TIER_PARAMS } from '../config/tiers.js';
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
 *   mode: 'cleaning'|'plugging',
 *   onMenu: () => void,
 *   onReset: () => void,
 *   onToggleMono: () => void,
 * }} opts
 */
export function createHUD(host, { spec, mode, onMenu, onReset, onToggleMono }) {
  const hud = document.createElement('div');
  hud.className = 'hud';

  const tierLabel = TIER_PARAMS[spec.tier].label.toUpperCase();
  const idx = String(spec.index).padStart(2, '0');

  const menuBtn = mkBtn('MENU', onMenu);
  const resetBtn = mkBtn('RESET', onReset);

  const title = document.createElement('div');
  title.className = 'hud__title';
  const lvEl = document.createElement('div');
  lvEl.className = 'hud__level';
  lvEl.textContent = spec.title;
  const subEl = document.createElement('div');
  subEl.className = 'hud__sub';
  subEl.textContent = `${tierLabel} ${idx} · ${MODES[mode].label}`;
  title.append(lvEl, subEl);

  const monoBtn = document.createElement('button');
  monoBtn.className = 'hud__badge hud__badge--mono';
  monoBtn.textContent = 'MONO';
  monoBtn.title = 'Toggle monochrome cables (high difficulty)';
  monoBtn.addEventListener('click', onToggleMono);

  const progress = document.createElement('span');
  progress.className = 'hud__progress';
  progress.textContent = '0/0 LINKED';

  const timer = document.createElement('span');
  timer.className = 'hud__timer timer';
  if (MODES[mode].timed) {
    timer.textContent = '00:00.0';
  } else {
    timer.textContent = mode === 'view' ? 'VIEW' : 'UNTIMED';
    timer.style.color = 'var(--text-dim)';
    timer.style.fontSize = '12px';
    timer.style.letterSpacing = '0.12em';
  }

  hud.append(menuBtn, title, monoBtn, progress, timer, resetBtn);
  host.appendChild(hud);

  const hint = document.createElement('div');
  hint.className = 'hint-bar';
  hint.textContent = MODES[mode].playable
    ? 'DRAG CONNECTOR · WHEEL ZOOM · DRAG EMPTY OR SPACE = PAN · R = RESET'
    : 'SPECTATOR MODE · WHEEL ZOOM · DRAG = PAN';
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
      progress.textContent = `${ws.seated}/${ws.total} LINKED`;
    },
    /** @param {boolean} on */
    setMono(on) {
      monoBtn.classList.toggle('hud__badge--on', on);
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
